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
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urlparse

import numpy as np
import torch
from faster_whisper import WhisperModel
from silero_vad import load_silero_vad
import websockets

from correct import load_corrector
from denoise import load_denoiser
from filters import clean_transcript

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("hearable-stt")

HOST = os.getenv("STT_HOST", "0.0.0.0")
PORT = int(os.getenv("STT_PORT", "8765"))
MODEL_NAME = os.getenv("STT_MODEL", "small")
DEVICE = os.getenv("STT_DEVICE", "cpu")
COMPUTE_TYPE = os.getenv("STT_COMPUTE_TYPE", "int8")
CPU_THREADS = int(os.getenv("STT_THREADS", "4"))
DENOISE_ENABLED = os.getenv("STT_DENOISE", "1").lower() not in ("0", "false", "no")
CORRECT_ENABLED = os.getenv("STT_CORRECT", "0").lower() in ("1", "true", "yes")
CORRECT_THREADS = int(os.getenv("STT_CORRECT_THREADS", "4"))
CACHE_DIR = os.getenv(
    "STT_CACHE_DIR", os.path.join(os.path.expanduser("~"), ".cache", "hearable-stt")
)

SAMPLE_RATE = 16000
VAD_WINDOW_SAMPLES = 512
SILENCE_FLUSH_SAMPLES = int(SAMPLE_RATE * 0.45)
PARTIAL_INTERVAL_SAMPLES = int(SAMPLE_RATE * 0.9)
MAX_UTTERANCE_SAMPLES = int(SAMPLE_RATE * 8.0)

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

denoiser = None
if DENOISE_ENABLED:
    try:
        denoiser = load_denoiser(CACHE_DIR)
        logger.info("GTCRN denoise stage ready (cache=%s)", CACHE_DIR)
    except Exception:
        logger.exception("GTCRN denoise unavailable, enhance requests pass through raw audio")

corrector = None
if CORRECT_ENABLED:
    try:
        corrector = load_corrector(
            CACHE_DIR,
            repo=os.getenv("STT_CORRECT_REPO", ""),
            filename=os.getenv("STT_CORRECT_FILE", ""),
            threads=CORRECT_THREADS,
        )
        logger.info("Transcript post-correction ready (threads=%d)", CORRECT_THREADS)
    except Exception:
        logger.exception("Post-correction unavailable, finals pass through raw text")


def transcribe_pcm(
    audio_f32: np.ndarray,
    lang: str,
    noisy: bool,
    names: str = "",
    enhance: bool = False,
) -> tuple[str, float | None]:
    if audio_f32.size < int(SAMPLE_RATE * 0.25):
        return "", None
    if enhance and denoiser is not None:
        audio_f32 = denoiser.enhance(audio_f32)
    vad_thresh = 0.62 if noisy else 0.48
    segments, _ = whisper_model.transcribe(
        audio_f32,
        language=lang,
        task="transcribe",
        beam_size=1 if DEVICE == "cpu" else 3,
        condition_on_previous_text=False,
        initial_prompt=(f"Conversation participants: {names}" if names else None),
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
    parts = []
    logprobs: list[float] = []
    for seg in segments:
        if seg.text and seg.text.strip():
            parts.append(seg.text.strip())
            if seg.avg_logprob is not None:
                logprobs.append(float(seg.avg_logprob))
    if not logprobs:
        return clean_transcript(" ".join(parts)), None
    avg_lp = sum(logprobs) / len(logprobs)
    confidence = max(0.0, min(1.0, 1.0 + avg_lp / 1.2))
    return clean_transcript(" ".join(parts)), round(confidence, 2)


class UtteranceSession:
    def __init__(self, lang: str, noisy: bool, names: str = "", enhance: bool = False) -> None:
        self.lang = "nl" if lang == "nl" else "en"
        self.noisy = noisy
        self.names = names
        self.enhance = enhance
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

    def ingest_frame(self, frame: np.ndarray, prob: float) -> list[str]:
        """Apply VAD gating for one 512-sample frame.

        Returns ordered events for the caller to emit: "speech-start",
        "flush" and/or "partial".
        """
        events: list[str] = []
        if prob >= self.vad_threshold:
            self.voiced_frames += 1
            self.silence_samples = 0
            self.speech_chunks.append(frame)
            self.speech_samples += frame.size
            self.samples_since_partial += frame.size

            if not self.is_speaking and self.voiced_frames >= self.min_speech_frames:
                self.is_speaking = True
                events.append("speech-start")
        elif self.is_speaking:
            self.speech_chunks.append(frame)
            self.speech_samples += frame.size
            self.silence_samples += frame.size
            self.samples_since_partial += frame.size
        else:
            self.voiced_frames = 0
            # Keep a small 160ms pre-roll buffer before speech onset
            self.speech_chunks.append(frame)
            self.speech_samples += frame.size
            if len(self.speech_chunks) > 5:
                removed = self.speech_chunks.pop(0)
                self.speech_samples -= removed.size

        if self.is_speaking:
            if (
                self.silence_samples >= SILENCE_FLUSH_SAMPLES
                or self.speech_samples >= MAX_UTTERANCE_SAMPLES
            ):
                events.append("flush")
            elif self.samples_since_partial >= PARTIAL_INTERVAL_SAMPLES:
                self.samples_since_partial = 0
                events.append("partial")
        return events


async def handle_client(ws: websockets.ServerConnection) -> None:
    parsed = urlparse(ws.request.path if ws.request else "/")
    params = parse_qs(parsed.query)
    lang = params.get("lang", ["nl"])[0]
    noisy = params.get("noisy", ["0"])[0] in ("1", "true", "yes")
    names = params.get("names", [""])[0][:200]
    enhance = params.get("enhance", ["0"])[0] in ("1", "true", "yes")
    session = UtteranceSession(lang=lang, noisy=noisy, names=names, enhance=enhance)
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
        text, confidence = await loop.run_in_executor(
            executor,
            transcribe_pcm,
            audio,
            session.lang,
            session.noisy,
            session.names,
            session.enhance,
        )
        if text and corrector is not None:
            text = await loop.run_in_executor(
                executor, corrector.correct, text, session.lang, session.names
            )
        if text:
            payload = {"type": "result", "tekst": text, "isFinal": True}
            if confidence is not None:
                payload["confidence"] = confidence
            await emit(payload)
        else:
            await emit({"type": "speaking", "speaking": False})

    async def emit_partial() -> None:
        if session.infer_busy or session.speech_samples < int(SAMPLE_RATE * 0.5):
            return
        session.infer_busy = True
        audio = np.concatenate(session.speech_chunks)
        try:
            text, confidence = await loop.run_in_executor(
                executor,
                transcribe_pcm,
                audio,
                session.lang,
                session.noisy,
                session.names,
                session.enhance,
            )
            if text and session.is_speaking:
                payload = {"type": "result", "tekst": text, "isFinal": False}
                if confidence is not None:
                    payload["confidence"] = confidence
                await emit(payload)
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
                    if "enhance" in ctrl:
                        session.enhance = bool(ctrl["enhance"])
                    if "names" in ctrl:
                        raw_names = ctrl["names"]
                        if isinstance(raw_names, list):
                            session.names = ", ".join(str(n) for n in raw_names)[:200]
                        elif isinstance(raw_names, str):
                            session.names = raw_names[:200]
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
                prob = float(
                    vad_model(torch.from_numpy(frame), SAMPLE_RATE).item()
                )
                for event in session.ingest_frame(frame, prob):
                    if event == "speech-start":
                        await emit({"type": "speaking", "speaking": True})
                    elif event == "flush":
                        await flush_final()
                    elif event == "partial":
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
