# Hearable Custom STT Service

Zero-storage WebSocket Speech-to-Text microservice built on **Silero VAD v5 (ONNX)** and **faster-whisper (CTranslate2)**.

## Features

- Processes 16 kHz mono `int16` PCM frames strictly in memory (no disk writes).
- Gates noise and clatter with Silero VAD v5 (`noisy=1` raises threshold to `0.65` and requires 5 voiced frames).
- Optional GTCRN neural denoise front-end (`enhance=1`, wired to the sender's "Noisy room" toggle): a ~0.5 MB streaming ONNX model (16 kHz native, RTF ~0.07) enhances each utterance before Whisper. Downloaded once to `STT_CACHE_DIR`, SHA-256 pinned, MIT licensed. Disable with `STT_DENOISE=0`.
- Optional post-correction (`STT_CORRECT=1`): a local GGUF LLM (default `Qwen/Qwen2.5-3B-Instruct-GGUF`, ~2 GB, cached in `STT_CACHE_DIR`) fixes punctuation, casing, and obvious misrecognitions on finalized utterances. Runs on-node, never on partials, and always falls back to the raw text on failure. Override the model via `STT_CORRECT_REPO` / `STT_CORRECT_FILE`, tune CPU with `STT_CORRECT_THREADS`.
- Disables cross-window conditioning (`condition_on_previous_text=False`) and enforces `no_speech_threshold=0.6` and `compression_ratio_threshold=2.4` to prevent Whisper hallucinations in babble noise.
- Emits `speaking`, partial `result` (`isFinal: false`), and finalized `result` (`isFinal: true`) JSON messages.

## Running on Hetzner CPU VPS

```bash
docker build -t hearable-stt ./stt-service
docker run -d --name hearable-stt -p 127.0.0.1:8765:8765 \
  -e STT_MODEL=small \
  -e STT_DEVICE=cpu \
  -e STT_COMPUTE_TYPE=int8 \
  -e STT_THREADS=4 \
  hearable-stt
```

Then configure Hearable's Node/Bun relay:

```bash
STT_WS_URL=ws://127.0.0.1:8765 bun run start
```

## Scaling Up to GPU

When deploying on a GPU host, set:

```bash
STT_MODEL=large-v3-turbo
STT_DEVICE=cuda
STT_COMPUTE_TYPE=int8_float16
```
