# Hearable Technical Specification: Low-Latency Mobile Speech Relay

## 1. Context and Problem Statement

Hearable's core architecture (Bun/Node `http` + `ws` relay, static HTML/vanilla JS, Tailwind CSS v4) is well-suited for zero-install table conversations: participants scan a QR code and join within seconds without downloading an app or creating an account.

However, real-world testing shows that the **speech-to-text (STT) layer** on mobile browsers is the primary bottleneck for following fast, multi-speaker conversations:

- **Web Speech API (`Standard`):** Behavior varies widely across mobile browsers. iOS Safari and several Android browsers drop continuous listening after short pauses, emit duplicate or stalled interim results, or lack support entirely (e.g., Firefox).
- **In-browser Whisper (`Local AI`):** Runs privately on-device via `@huggingface/transformers@4`, but processes 1-5s audio chunks sequentially. Capable desktop browsers can use `whisper-small` on WebGPU, while mobile browsers use the smaller `whisper-tiny` WASM floor for stability, at the cost of accuracy.

This specification defines the phased upgrade path to achieve sub-second, reliable live captioning across iOS, Android, and desktop browsers while preserving Hearable's zero-install and privacy-first principles.

## 2. Goals and Non-Goals

### Goals
- **Sub-second perceived latency:** Show live speaking feedback immediately and deliver partial captions within `<= 500ms` (streaming mode) or `<= 1.2s` (local mode).
- **Cross-browser mobile reliability:** Consistent behavior on iOS Safari, Android Chrome, and desktop browsers without requiring native app installation.
- **Zero audio persistence:** Never write audio to disk or a database; keep an on-device Local AI option available at all times.
- **Bilingual EN/NL parity:** Seamless switching between English and Dutch for both UI copy and STT language models.

### Non-Goals
- User accounts, login walls, or cloud transcript storage.
- Heavy single-page application frameworks that slow down first-load QR joins.
- Server-side speaker diarization on a single shared microphone (Hearable uses per-phone attribution).

## 3. Phased Architecture Roadmap

**Product direction (decided 2026-12): hybrid.** Local, on-device transcription stays the privacy-first default; an opt-in **Pro (Server)** mode streams audio to Hearable's own zero-storage STT service for maximum accuracy. Speakers always see which mode is active and what happens to their audio.

### Phase 1: Local In-Browser STT (`transformers.js` v4), in progress
Local AI runs in `public/whisper-worker.js` on `@huggingface/transformers@4` (jsDelivr). Desktop WebGPU clients use `onnx-community/whisper-small` (fp32 encoder + q4 decoder), high-memory or high-core desktops try `whisper-large-v3-turbo` first, and all mobile clients use `onnx-community/whisper-tiny` (q8) on WASM because Safari's large-model WebGPU path can terminate the whole tab before a fallback can run. Transformers.js v4 adds the rewritten WebGPU runtime and WebGPU on Safari 26+. For field testing, append `whisperDevice=wasm`, `whisperDevice=webgpu`, or `whisperDevice=auto` to the sender URL, or set the `hearable_whisper_device` localStorage key to the same value.
- **Done:** v4 upgrade, `whisper-small` WebGPU model on desktop, aggregate `progress_total` download progress, WASM fallback, mobile WebGPU avoidance, client-side VAD + hallucination filtering, worker failure recovery guards, and device-tiered model selection (`whisper-large-v3-turbo` fp16 encoder + q4 decoder on non-mobile devices with >=8 cores or >=8 GB memory, `whisper-small` on other desktop WebGPU devices, `whisper-tiny` q8 as the mobile and WASM floor).
- **Next local upgrades:**
  - Watch `onnx-community/Voxtral-Mini-4B-Realtime-2602-ONNX`: first true in-browser streaming ASR with Dutch (~7% Fleurs WER at 480 ms delay), viable once device budgets allow 4B-class models.
  - `sherpa-onnx` WASM streaming Zipformer remains blocked on a Dutch streaming checkpoint. *(Note: `onnx-community/moonshine-tiny` is English-only and does not support Dutch natively.)*

### Phase 2: Opt-in Pro Server STT (`Sub-500ms`), partially built
Add a **Pro** speaker engine that streams audio to Hearable's own zero-storage STT service. Local AI remains the default; Pro is an explicit opt-in per speaker.
- **Already built:** `stt-service/` (Python/FastAPI, Silero VAD v5 + faster-whisper, strictly in-memory, hallucination guards: `condition_on_previous_text=False`, `no_speech_threshold=0.6`, `compression_ratio_threshold=2.4`) and the `/ws-stt` binary relay proxy in `src/server.js` (`STT_WS_URL`).
- **Transport:** 16 kHz mono PCM16 frames over `/ws-stt` from the speaker's `AudioWorklet` to the relay, piped to the STT worker and discarded immediately.
- **Model tiers:**
  - CPU (Hetzner): `faster-whisper` `small`/`int8`, modest quality gain over browser.
  - GPU (EU node): `large-v3-turbo` `int8_float16`, the real accuracy jump (~5–8% WER in noisy rooms vs ~15%+ for phone-sized models).
  - Front-end chain, shipped: Silero VAD v5 → GTCRN 16 kHz denoiser (`enhance=1`, driven by the "Noisy room" toggle) → STT. The streaming ONNX model is downloaded once into `STT_CACHE_DIR` (SHA-256 pinned) and can be disabled via `STT_DENOISE=0`.
- **Already shipped since:** sender UI opt-in via the engine switcher in the talk dock (`Server AI` appears only when `/api/capabilities.serverStt` is true, privacy hint under the switcher), streaming partial forwarding, and the "Noisy room" toggle (`noisy=1`).
- **Remaining work:** GPU node deployment.
- **Privacy contract:** audio is never written to disk; the UI explicitly distinguishes on-device (`Local AI`) from streamed (`Pro`) modes; `result`/`speaking` broadcast contracts stay unchanged for reading screens.

### Phase 5: Smart Accuracy Layer
The levers that turn "a transcriber" into "a smart tool", in order of impact per effort:
- **Context bias (biggest remaining error class: proper nouns), shipped:** participant names are harvested from room broadcasts (`talkDock.noteParticipant`), always including the speaker's own name. Local AI sends them as `prompt_ids` (tokenizer-encoded, no special tokens) per transcribe call; the Pro path forwards a `names` list via `/ws-stt` query param and live `config` messages to the STT service, which applies them as `initial_prompt` in faster-whisper. The "Extra words" field (visible for Local/Server AI) adds speaker-entered terms, persisted per room in localStorage and merged into the bias list. Remaining: prompt context for Voxtral.
- **Confidence signaling, shipped (server path):** `stt-service` emits a normalized `confidence` (0–1, from segment `avg_logprob`) on every `result`; the relay forwards it and room history keeps it. Finals below 0.55 render with a dotted ember underline + localized tooltip ("Unsure transcription" / "Onzekere transcriptie"). transformers.js does not expose logprobs, so the Local AI path is unmarked for now; interim results are intentionally unmarked (already styled as ephemeral).
- **Post-correction, shipped (server path, opt-in):** `stt-service/correct.py` runs a local GGUF LLM (default Qwen2.5-3B-Instruct Q4_K_M) over finalized turns only, fixing punctuation, casing, and obvious misrecognitions. Enable with `STT_CORRECT=1`; sanity checks fall back to raw text, names bias is included in the prompt. The Local AI path stays unhandled (an in-browser LM via transformers.js is a later option).
- **Neural denoise, shipped:** GTCRN ONNX (16 kHz, ~16 ms hop, RTF ~0.07) is the optional front-end stage in `stt-service` (`denoise.py`), active when a speaker enables "Noisy room". It denoises each utterance with a fresh streaming state before Whisper, so VAD gating and the broadcast contract are unchanged.

### Phase 3: Host PWA and Screen-Awake Resilience
Improve reliability for the hard-of-hearing host reading across a table:
- Add `public/manifest.webmanifest` and a minimal service worker for offline shell caching (excluding live `/ws` and `/r/:roomId` room state).
- Allow the host to install Hearable to the home screen for full-viewport reading without browser chrome.
- Pair `navigator.wakeLock` with automatic re-acquisition on `visibilitychange` and clear visual feedback if wake-lock is unavailable.

### Phase 4: Modular Client Build and Automated Testing
When `public/shared.js` grows beyond simple IIFE maintenance:
- Migrate client modules to TypeScript + lightweight ES module bundling (e.g., Vite + vanilla TS or Preact, keeping gzipped JS under `25 KB` excluding worker models).
- Add automated unit and integration tests for:
  - Per-speaker interim turn tracking and deduplication (`createTranscript`).
  - VAD silence-flush and FIFO queue behavior.
  - WebSocket room PIN/lock/end state transitions and reconnects.

## 4. WebSocket Protocol Summary

| Message Type | Direction | Stored in History | Purpose |
|---|---|---|---|
| `speaking` | Speaker -> Relay -> Room | No | Live `"is speaking"` pulse before text arrives |
| `result` (`isFinal: false`) | Speaker -> Relay -> Room | No | Throttled (`~100ms`) live partial caption |
| `result` (`isFinal: true`) | Speaker -> Relay -> Room | Yes (max 200 items in memory) | Finalized, punctuated turn |
| `history` | Relay -> Host | In-memory only | Replays recent final turns on host reconnect |
| `room_state` | Host <-> Relay | In-memory only | Room lock (`locked`) and end (`4004`) controls |

## 5. Acceptance Criteria

1. **Latency:**
   - Speaking indicator (`speaking: true`) appears on the host screen within `<= 250ms` of voice onset.
   - Streaming mode delivers first partial word within `<= 500ms`; Local AI delivers finalized short turns within `<= 1.2s` after pause.
2. **Multi-speaker Clarity:**
   - Two speakers talking in alternation or slight overlap never merge into the wrong speaker's turn or leave stale pulsing indicators.
3. **Mobile Compatibility:**
   - Verified end-to-end on iOS Safari and Android Chrome over mobile networks, including quick-type fallback when ambient noise exceeds STT accuracy.
4. **Type Safety:**
   - `bun run typecheck` and `bun run build:css` pass with zero errors.
