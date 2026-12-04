"""Hearable custom zero-storage streaming STT microservice.

Receives 16 kHz mono int16 PCM frames over WebSocket, gates speech with
Silero VAD v5 (ONNX), and transcribes via faster-whisper in memory with
anti-hallucination decoding thresholds tuned for noisy table conversations.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urlparse

import numpy as np
from faster_whisper import WhisperModel
from silero_vad import load_silero_vad
import websockets

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("hearable-stt")

HOST = os.getenv("STT_HOST", "0.0.0.0")
PORT = int(os.getenv("STT_PORT", "8765"))
MODEL_NAME = os.getenv("STT_MODEL", "small")
DEVICE = os.getenv("STT_DEVICE", "cpu")
COMPUTE_TYPE = os.getenv("STT_COMPUTE_TYPE", "int8")
CPU_THREADS = int(os.getenv("STT_THREADS", "4"))

SAMPLE_RATE = 16000
VAD_WINDOW_SAMPLES = 512
SILENCE_FLUSH_SAMPLES = int(SAMPLE_RATE * 0.45)
PARTIAL_INTERVAL_SAMPLES = int(SAMPLE_RATE * 0.9)
MAX_UTTERANCE_SAMPLES = int(SAMPLE_RATE * 8.0)

HALLUCINATIONS = {
    "thank you.",
    "thank you",
    "thanks for watching.",
    "bedankt voor het kijken.",
    "ondertiteling ingediend door de amara.org gemeenschap",
}
BRACKETED_RE = re.compile(r"^(\[.*\]|\(.*\)|[.\s…♪♫]+)$")

logger.info(
    "Loading faster-whisper model=%s device=%s compute=%s threads=%d",
    MODEL_NAME,
    DEVICE,
    COMPUTE_TYPE,
    CPU_THREADS,
)
whisper_model = WhisperModel(
    MODEL_NAME,
    device=DEVICE,
    compute_type=COMPUTE_TYPE,
    cpu_threads=CPU_THREADS,
)
vad_model = load_silero_vad(onnx=True)
executor = ThreadPoolExecutor(max_workers=int(os.getenv("STT_WORKERS", "2")))


def clean_transcript(text: str) -> str:
    cleaned = text.strip()
    if not cleaned:
        return ""
    if BRACKETED_RE.match(cleaned):
        return ""
    if cleaned.lower() in HALLUCINATIONS:
        return ""
    return cleaned


def transcribe_pcm(audio_f32: np.ndarray, lang: str, noisy: bool) -> str:
    if audio_f32.size < int(SAMPLE_RATE * 0.25):
        return ""
    vad_thresh = 0.62 if noisy else 0.48
    segments, _ = whisper_model.transcribe(
        audio_f32,
        language=lang,
        task="transcribe",
        beam_size=1 if DEVICE == "cpu" else 3,
        condition_on_previous_text=False,
        vad_filter=True,
        vad_parameters={
            "threshold": vad_thresh,
            "min_speech_duration_ms": 180 if noisy else 120,
            "min_silence_duration_ms": 400,
        },
        no_speech_threshold=0.6,
        compression_ratio_threshold=2.4,
        log_prob_threshold=-1.0,
    )
    parts = [seg.text.strip() for seg in segments if seg.text and seg.text.strip()]
    return clean_transcript(" ".join(parts))


class UtteranceSession:
    def __init__(self, lang: str, noisy: bool) -> None:
        self.lang = "nl" if lang == "nl" else "en"
        self.noisy = noisy
        self.vad_threshold = 0.65 if noisy else 0.48
        self.min_speech_frames = 5 if noisy else 3
        self.pending_pcm = np.zeros(0, dtype=np.float32)
        self.speech_chunks: list[np.ndarray] = []
        self.speech_samples = 0
        self.silence_samples = 0
        self.voiced_frames = 0
        self.is_speaking = False
        self.samples_since_partial = 0
        self.infer_busy = False

    def reset_utterance(self) -> None:
        self.speech_chunks.clear()
        self.speech_samples = 0
        self.silence_samples = 0
        self.voiced_frames = 0
        self.is_speaking = False
        self.samples_since_partial = 0


async def handle_client(ws: websockets.ServerConnection) -> None:
    parsed = urlparse(ws.request.path if ws.request else "/")
    params = parse_qs(parsed.query)
    lang = params.get("lang", ["nl"])[0]
    noisy = params.get("noisy", ["0"])[0] in ("1", "true", "yes")
    session = UtteranceSession(lang=lang, noisy=noisy)
    loop = asyncio.get_running_loop()

    async def emit(payload: dict) -> None:
        try:
            await ws.send(json.dumps(payload))
        except Exception:
            pass

    async def flush_final() -> None:
        if session.speech_samples == 0:
            if session.is_speaking:
                session.reset_utterance()
                await emit({"type": "speaking", "speaking": False})
            return
        audio = np.concatenate(session.speech_chunks)
        session.reset_utterance()
        text = await loop.run_in_executor(
            executor, transcribe_pcm, audio, session.lang, session.noisy
        )
        if text:
            await emit({"type": "result", "tekst": text, "isFinal": True})
        else:
            await emit({"type": "speaking", "speaking": False})

    async def emit_partial() -> None:
        if session.infer_busy or session.speech_samples < int(SAMPLE_RATE * 0.5):
            return
        session.infer_busy = True
        audio = np.concatenate(session.speech_chunks)
        try:
            text = await loop.run_in_executor(
                executor, transcribe_pcm, audio, session.lang, session.noisy
            )
            if text and session.is_speaking:
                await emit({"type": "result", "tekst": text, "isFinal": False})
        finally:
            session.infer_busy = False

    try:
        async for message in ws:
            if isinstance(message, str):
                try:
                    ctrl = json.loads(message)
                except json.JSONDecodeError:
                    continue
                if ctrl.get("type") == "flush":
                    await flush_final()
                elif ctrl.get("type") == "config":
                    if ctrl.get("lang") in ("nl", "en"):
                        session.lang = ctrl["lang"]
                    if "noisy" in ctrl:
                        session.noisy = bool(ctrl["noisy"])
                        session.vad_threshold = 0.65 if session.noisy else 0.48
                        session.min_speech_frames = 5 if session.noisy else 3
                continue

            if not message:
                continue
            pcm_i16 = np.frombuffer(message, dtype=np.int16)
            if pcm_i16.size == 0:
                continue
            pcm_f32 = pcm_i16.astype(np.float32) / 32768.0
            session.pending_pcm = np.concatenate((session.pending_pcm, pcm_f32))

            while session.pending_pcm.size >= VAD_WINDOW_SAMPLES:
                frame = session.pending_pcm[:VAD_WINDOW_SAMPLES]
                session.pending_pcm = session.pending_pcm[VAD_WINDOW_SAMPLES:]
                prob = float(vad_model(frame, SAMPLE_RATE).item())

                if prob >= session.vad_threshold:
                    session.voiced_frames += 1
                    session.silence_samples = 0
                    session.speech_chunks.append(frame)
                    session.speech_samples += frame.size
                    session.samples_since_partial += frame.size

                    if not session.is_speaking and session.voiced_frames >= session.min_speech_frames:
                        session.is_speaking = True
                        await emit({"type": "speaking", "speaking": True})
                elif session.is_speaking:
                    session.speech_chunks.append(frame)
                    session.speech_samples += frame.size
                    session.silence_samples += frame.size
                    session.samples_since_partial += frame.size
                else:
                    session.voiced_frames = 0
                    # Keep a small 160ms pre-roll buffer before speech onset
                    session.speech_chunks.append(frame)
                    session.speech_samples += frame.size
                    if len(session.speech_chunks) > 5:
                        removed = session.speech_chunks.pop(0)
                        session.speech_samples -= removed.size

                if session.is_speaking:
                    if (
                        session.silence_samples >= SILENCE_FLUSH_SAMPLES
                        or session.speech_samples >= MAX_UTTERANCE_SAMPLES
                    ):
                        await flush_final()
                    elif session.samples_since_partial >= PARTIAL_INTERVAL_SAMPLES:
                        session.samples_since_partial = 0
                        asyncio.create_task(emit_partial())
    except websockets.ConnectionClosed:
        pass
    finally:
        await flush_final()


async def main() -> None:
    logger.info("Hearable STT service listening on ws://%s:%d", HOST, PORT)
    async with websockets.serve(handle_client, HOST, PORT, max_size=2**20):
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
