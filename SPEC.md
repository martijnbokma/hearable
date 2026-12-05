# Hearable Technical Specification: Low-Latency Mobile Speech Relay

## 1. Context and Problem Statement

Hearable's core architecture (Bun/Node `http` + `ws` relay, static HTML/vanilla JS, Tailwind CSS v4) is well-suited for zero-install table conversations: participants scan a QR code and join within seconds without downloading an app or creating an account.

However, real-world testing shows that the **speech-to-text (STT) layer** on mobile browsers is the primary bottleneck for following fast, multi-speaker conversations:

- **Web Speech API (`Standard`):** Behavior varies widely across mobile browsers. iOS Safari and several Android browsers drop continuous listening after short pauses, emit duplicate or stalled interim results, or lack support entirely (e.g., Firefox).
- **In-browser `whisper-small` (`Local AI`):** Runs privately on-device via `@huggingface/transformers@4`, but requires downloading a ~400 MB model and processing 1-5s audio chunks sequentially, introducing 1.5-3+ seconds of latency on phones without WebGPU.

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

### Phase 1: Lightweight Local In-Browser STT (`whisper-tiny` / `Sherpa-ONNX`)
Replace `onnx-community/whisper-base` in `public/whisper-worker.js` with a smaller, lower-latency multilingual on-device model:
- **Primary model:** `onnx-community/whisper-tiny` (~41 MB quantized) via `@huggingface/transformers@4`, supporting both Dutch (`nl`) and English (`en`) out of the box without reloading weights on language switch. *(Note: `onnx-community/moonshine-tiny` is English-only and does not support Dutch natively.)*
- **Future streaming upgrade:** `sherpa-onnx` WASM streaming Zipformer if multilingual Dutch/English streaming checkpoints become available.
- **Requirements:**
  - Keep WebGPU with automatic WASM fallback.
  - Retain client-side VAD (`~450ms` silence flush, `2.0s` max chunk, FIFO queue) and hallucination filtering.
  - Display download progress clearly and cache model weights in browser storage (`CacheStorage` / IndexedDB).

### Phase 2: Optional Zero-Storage Streaming STT Relay (`Sub-500ms`)
Add a third speaker engine option (**Fast / Streaming**) or upgrade **Standard** with a streaming backend fallback when Web Speech API is unavailable or unreliable:
- **Transport:** Stream 16 kHz mono PCM16 (or Opus) frames over WebSocket (`/ws` binary frames or dedicated `/ws-stt`) from the speaker's `AudioWorklet` to the relay server.
- **STT Engine Options:**
  - **Self-hosted (EU):** `WhisperLive` or `Wyoming-Faster-Whisper` on a dedicated GPU node, processing frames strictly in memory.
  - **Managed EU API:** Streaming WebSocket API (e.g., Gladia, Deepgram, or Speechmatics EU endpoint) with zero-retention / no-logging enabled.
- **Privacy Contract:**
  - Audio frames are piped directly to the STT stream and discarded immediately after transcription; nothing is written to disk.
  - Speakers explicitly see whether their selected mode runs on-device (`Local AI`) or streams temporarily for transcription.
  - Existing `result` (`isFinal: true | false`) and `speaking` (`true | false`) WebSocket broadcast contracts remain unchanged for all reading screens.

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
