# Speech-to-Text (STT) Research and Architecture Blueprint for Hearable

This report synthesizes primary-source research on building and optimizing a custom, noise-robust, zero-storage Speech-to-Text (STT) service for **Hearable**, a live speech transcription relay for hard-of-hearing and deaf users in noisy environments (restaurants, pubs, clinics, and meetings) supporting **Dutch (`nl`)** and **English (`en`)**.

---

## 1. State of the Art in Open-Source Streaming STT (2024 to 2026)

### 1.1 `faster-whisper` (CTranslate2) and `whisper-large-v3-turbo`

- **Source:** [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper)
- **Architecture:** Re-implements OpenAI's Whisper models on top of CTranslate2, supporting `int8` on CPU (`compute_type="int8"`) and `int8_float16` or `float16` on NVIDIA CUDA GPUs.
- **`whisper-large-v3-turbo`:** OpenAI's pruned variant (~809M parameters) reduces decoder layers from 32 (in `large-v3`) down to 4 while keeping the full encoder. Community benchmarks report a 4x to 7x speedup over `large-v3` with only a minor Word Error Rate (WER) trade-off (~0.3% to 0.7% on standard English benchmarks), while `int8` quantization reduces GPU VRAM from ~2.5 GB to ~1.5 GB.
- **Dutch + English support:** Full multilingual support for both `nl` and `en` in a single model checkpoint, with explicit language forcing (`language="nl"` or `"en"`) or auto-detection.
- **Streaming caveat:** `faster-whisper` is natively an utterance/chunked encoder-decoder engine, not a frame-by-frame transducer. Real-time streaming requires a sliding-window or VAD-segmented wrapper (such as `WhisperLive`, `WhisperLiveKit`, or `SimulStreaming`).

### 1.2 `whisper.cpp` (GGML / Metal) and `whisper-stream`

- **Source:** [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp)
- **Architecture:** Pure C/C++ implementation using GGML tensors with AVX2/AVX-512 on x86-64 CPUs, NEON/Metal on Apple Silicon, and CUDA on NVIDIA GPUs.
- **`whisper-stream` (`examples/stream/stream.cpp`):** Captures audio and runs either fixed-interval sliding windows (`--step 500 --length 5000`, sampling every 500 ms over a 5 s window) or VAD-gated sliding windows (`--step 0 --length 30000 -vth 0.6`) so inference only triggers when speech is detected.
- **Dutch + English support:** Full multilingual support across `tiny`, `base`, `small`, `medium`, and `large-v3-turbo` GGML models.

### 1.3 Streaming Whisper Wrappers: `WhisperLive`, `WhisperLiveKit`, and `SimulStreaming`

- **`ufal/whisper_streaming` and `LocalAgreement`:** Developed by Charles University (UFAL), [ufal/whisper_streaming](https://github.com/ufal/whisper_streaming) introduced the **LocalAgreement** policy for simultaneous transcription. It processes incoming audio chunks incrementally and compares consecutive hypotheses, locking ("committing") the longest common prefix across updates and using forced decoding for the committed prefix.
- **`ufal/SimulStreaming`:** [ufal/SimulStreaming](https://github.com/ufal/SimulStreaming) replaces LocalAgreement with an attention-guided policy (`AlignAtt`) that uses cross-attention weights to decide how far decoding can advance without waiting for future audio, reducing latency compared to heuristic prefix agreement.
- **`QuentinFuxa/WhisperLiveKit`:** [QuentinFuxa/WhisperLiveKit](https://github.com/QuentinFuxa/WhisperLiveKit) packages `SimulStreaming` (`AlignAtt`) and `LocalAgreement` into a ready-to-run real-time server with optional speaker diarization.
- **`collabora/WhisperLive`:** [collabora/WhisperLive](https://github.com/collabora/WhisperLive) provides a WebSocket client-server architecture with Silero VAD filtering and pluggable backends for `faster_whisper` (CTranslate2) and `tensorrt_llm` (compiled TensorRT `.plan` engines in C++ or Python sessions for high-concurrency NVIDIA GPU serving).

### 1.4 `Sherpa-ONNX` (Next-Gen Kaldi Streaming)

- **Source:** [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)
- **Architecture:** C++/ONNX Runtime framework supporting streaming Zipformer/Emformer transducers, CTC models, and offline/chunked Whisper and NeMo models across server CPUs, mobile, and WebAssembly.
- **Dutch + English limitation (verified):** As of its current pre-trained streaming Zipformer catalog, `sherpa-onnx` provides dedicated streaming Zipformers for English, Chinese-English bilingual, French, German, Spanish, Russian, Korean, Bengali, and an 8-language Asian/English transducer, **but no dedicated Dutch (`nl`) streaming Zipformer checkpoint**. Dutch in `sherpa-onnx` must currently use offline/chunked NeMo or Whisper ONNX exports.

### 1.5 Newer Open-Weight Models: Parakeet, Canary, Kyutai, and Moonshine

| Model / Project | Primary Source | Parameters | Dutch (`nl`) STT Support | English (`en`) STT Support | Streaming Behavior & Notes |
|---|---|---|---|---|---|
| **NVIDIA Parakeet TDT 0.6B v3** | [nvidia/parakeet-tdt-0.6b-v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) | 600M | **Yes** (12.78% test WER; community Dutch fine-tune [parakeet-tdt-0.6b-dutch](https://huggingface.co/yuriyvnv/parakeet-tdt-0.6b-dutch) reaches 5.33% WER) | **Yes** | FastConformer-TDT with automatic language detection, punctuation, and capitalization. Naive chunking causes frame-alignment drift because TDT predicts token durations; requires NeMo streaming inference or `parakeet-stream`. |
| **NVIDIA Canary 1B v2** | [nvidia/canary-1b-v2](https://huggingface.co/nvidia/canary-1b-v2) | 1B | **Yes** (ASR + EN/NL translation) | **Yes** | Multitask ASR and speech translation across European languages trained on NVIDIA Granary. Heavier than Parakeet v3 for pure transcription. |
| **Kyutai Delayed Streams Modeling** | [kyutai-labs/delayed-streams-modeling](https://github.com/kyutai-labs/delayed-streams-modeling) | 1B / 2.6B | **No** (`stt-1b-en_fr` is EN+FR; `stt-2.6b-en` is EN-only) | **Yes** | Native 0.5 s delay streaming with semantic VAD, but unusable for Hearable's Dutch requirement. |
| **Moonshine** | [moonshine-ai/moonshine](https://github.com/moonshine-ai/moonshine) | Tiny / Base | **No for STT** (Dutch is supported for TTS only; core STT covers EN, ES, DE, ZH, JA, KO, VI, TL, UK, AR) | **Yes** | Very fast on-device EN STT, but not viable for bilingual EN/NL Hearable rooms. |

**Key takeaway for Hearable:** Only **Whisper (`large-v3-turbo` / `small`)** and **NVIDIA Parakeet (`parakeet-tdt-0.6b-v3`) / Canary (`canary-1b-v2`)** natively cover both Dutch and English among the modern open-source options.

---

## 2. Noisy-Environment Audio Front-End and Robustness

Real-world Hearable venues (restaurants, pubs, clinics) feature **non-stationary babble noise** (competing nearby voices) and reverberation, which differ fundamentally from steady-state fan or traffic noise.

### 2.1 Browser WebRTC `getUserMedia` Constraints

- **Source:** [MDN MediaTrackConstraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints)
- **`noiseSuppression`:** Suppresses steady-state background noise and hums. Useful as a baseline on mobile phones, though aggressive browser NS can attenuate soft consonants if stacked blindly with server-side neural denoisers.
- **`echoCancellation`:** Prevents speaker output from looping back into the microphone. In Hearable, speakers hold their own phones and the host screen is silent (text-only), so echo is rarely an issue, though keeping `echoCancellation: true` helps if two phones sit close together on a table.
- **`autoGainControl` (AGC):** Normalizes microphone gain across varying speaker distances. **Caveat in noisy rooms:** During pauses between words, AGC boosts gain on background pub/restaurant babble, making background chatter louder right before VAD/STT sees it. When using a custom `AudioWorklet` pipeline, consider making AGC configurable or pairing `autoGainControl: true` with strict neural VAD gating.

### 2.2 Voice Activity Detection: Silero VAD v5 (ONNX)

- **Source:** [snakers4/silero-vad](https://github.com/snakers4/silero-vad)
- **Specs & Performance:** ~2 MB ONNX model operating on 512-sample chunks (31.25 ms at 16 kHz). Official single-thread CPU benchmarks (AMD Ryzen Threadripper 3960X, 1 thread, batch size 1) measure **0.189 ms per 31.25 ms chunk** (Real-Time Factor `< 0.01`, inverse RTF ~165).
- **Role in Hearable:** Running Silero VAD v5 on the server (and/or lightweight energy/VAD gating on the client) before STT inference prevents wasted compute during silence and stops Whisper from decoding pure background noise. In babble environments, raising the speech probability threshold (e.g., `0.5` to `0.65`) and requiring minimum speech duration (`min_speech_duration_ms` ~150-250 ms) prevents brief clinks, laughter, or distant chatter from triggering transcription.

### 2.3 Neural Speech Enhancement: DeepFilterNet, RNNoise, and GTCRN

| Enhancer | Primary Source | Sample Rate & Framing | Model Size / Complexity | CPU Performance & Trade-offs |
|---|---|---|---|---|
| **GTCRN** (Grouped Temporal Convolutional Recurrent Network) | [GTCRN ONNX / benchmarks](https://github.com/Xiaobin-Rong/gtcrn) | **16 kHz** wideband, 512 N_FFT, 256 hop (**16 ms** chunk) | ~23k to 48k parameters (sub-MB ONNX) | Measured **RTF ~0.07** on a 12th-gen Intel i5-12400 (~14x faster than real-time on 1 core). Native 16 kHz match means **zero resampling** before Silero VAD and Whisper/Parakeet. |
| **DeepFilterNet** | [Rikorose/DeepFilterNet](https://github.com/Rikorose/DeepFilterNet) | **48 kHz** full-band, ~20-30 ms lookahead | Rust + PyTorch ERB/GRU + deep filtering | Sub-real-time on single CPU core; heavier than GTCRN and requires 48 kHz input (downsampling to 16 kHz afterward for STT). |
| **RNNoise** | [xiph/rnnoise](https://github.com/xiph/rnnoise) | **48 kHz** mono 16-bit PCM, fixed **480-sample (10 ms)** frames | Tiny recurrent C library | Negligible CPU and 10 ms latency, but targets stationary noise at 48 kHz; less effective than GTCRN/DeepFilterNet on non-stationary pub babble. |

**Recommendation for Hearable:** **GTCRN (16 kHz ONNX)** is the strongest fit for a CPU-based `/ws-stt` pipeline because it operates natively at 16 kHz (matching `AudioWorklet`, Silero VAD, and STT), adds only ~16 ms algorithmic latency, and runs at ~0.07 RTF per stream on a single CPU core. Keep enhancement **toggleable** (e.g., `"Noisy room"` toggle on `/sender`), because aggressive denoising on clean speech can occasionally introduce artifacts that slightly hurt ASR accuracy.

### 2.4 Whisper Hallucination Mitigation in Babble Noise

Based on [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) issues and decoding controls:
1. **Disable cross-window text conditioning (`condition_on_previous_text=False`):** Prevents a single misheard phrase or babble hallucination from feeding back into the decoder prompt and causing infinite repetition loops.
2. **Gate strictly with Silero VAD (`vad_filter=True`):** Never feed unvoiced or pure-noise windows to Whisper.
3. **Tune rejection thresholds:**
   - `no_speech_threshold` (e.g., `0.6`): Skips segments where the decoder's `<|nospeech|>` probability is high.
   - `compression_ratio_threshold` (e.g., `2.4`): Rejects repetitive zlib-compressible loops (such as repeated `"Thank you"` or `"Subtitles by..."`).
   - `log_prob_threshold` (default `-1.0`): Triggers temperature fallback or rejection when average token log-probability is too low.
4. **Force room language (`language="nl"` or `"en"`):** Disabling per-chunk auto-language-detection in noisy rooms prevents Whisper from hallucinating random foreign tokens when background babble confuses the language token.

---

## 3. User Needs and Accessibility Standards for Deaf and Hard-of-Hearing Users

- **Primary Sources:** [W3C WCAG 2.2 Understanding SC 1.2.4: Captions (Live, Level AA)](https://www.w3.org/WAI/WCAG22/Understanding/captions-live.html), [WCAG SC 1.2.9: Audio-only (Live, Level AAA)](https://www.w3.org/WAI/WCAG22/Understanding/audio-only-live.html), and [W3C Technique G157](https://www.w3.org/WAI/WCAG22/Techniques/general/G157).

### Core Principles Applicable to Hearable

1. **Low Perceived Latency and Pacing:** Live captions must keep pace with the conversation so the reader can follow turn-taking and respond naturally. Hearable's two-stage signaling (`speaking: true` within `<= 250 ms` of voice onset, followed by throttled `isFinal: false` partials within `<= 500 ms`) directly bridges the gap before a finalized sentence arrives.
2. **Explicit Speaker Identification:** WCAG 1.2.4 explicitly requires captions to identify who is speaking so users who cannot hear the audio track do not lose track of rapid speaker changes. Hearable's per-phone attribution (`naam` per connected `/sender` socket) is structurally superior to single-mic diarization in noisy pubs because speaker identity comes from the authenticated device, not acoustic clustering.
3. **Punctuation, Capitalization, and Readability:** Unpunctuated walls of lowercase text significantly increase cognitive load at conversational speed. Models with native punctuation and capitalization (`whisper-large-v3-turbo`, `parakeet-tdt-0.6b-v3`) or fast sentence-final formatting (`Hearable.formatSentence`) are essential.
4. **Graceful Error Recovery in Noisy Rooms:** When ambient babble exceeds STT accuracy, the reader needs visible status cues (e.g., connection state, active mic indicator, or low-confidence/reconnecting feedback) and an immediate manual fallback (Hearable's quick-type input on `/sender`) so a speaker can type a critical word, name, or number without stalling the conversation.

---

## 4. Infrastructure and Hardware Trade-Offs (Hetzner CPU VPS vs. GPU / Apple Silicon)

| Hardware Tier | Engine & Model | Observed / Expected Performance (RTF) | Concurrency & Cost Trade-Offs |
|---|---|---|---|
| **Hetzner CPU VPS (x86-64 vCPUs, AVX2)** | `faster-whisper` (`small`, `int8`) or `sherpa-onnx` (`parakeet-tdt-0.6b-v3`, `int8`/FP32) | `parakeet-tdt-0.6b-v3` ONNX FP32 on 2 vCPUs (AVX2): **RTF ~0.328** (~2.7 GB RAM). `faster-whisper` `small` `int8`: sub-real-time on 2-4 vCPUs. `large-v3-turbo` `int8` on CPU: **RTF ~0.02-0.05** only on high-core-count desktop CPUs; on shared 2-4 vCPU cloud nodes, `large-v3-turbo` latency spikes under concurrent speakers. | Lowest cost, stays on existing EU Hetzner node. Viable for **1-2 concurrent speakers** using `parakeet-tdt-0.6b-v3` (ONNX INT8) or `faster-whisper` `small` (`int8`), plus Silero VAD (`<0.01` RTF) and GTCRN (`~0.07` RTF). |
| **Dedicated NVIDIA GPU Node (EU)** | `faster-whisper` (`large-v3-turbo`, `int8_float16`) via `WhisperLive` / `WhisperLiveKit` | **RTF ~0.01 to 0.02** (~1.5 GB VRAM in `int8`). Sub-300 ms chunk inference even with beam search. | Supports **10+ concurrent rooms/speakers** with highest Dutch+English accuracy (`large-v3-turbo`), at higher monthly GPU rental cost. |
| **Apple Silicon (M-series, local / dedicated host)** | `whisper.cpp` (Metal) or `sherpa-onnx` (`parakeet-tdt-0.6b-v3` INT8) | `parakeet-tdt-0.6b-v3` via `sherpa-onnx`: **RTF ~0.028 to 0.03** (~30-35x real-time). `whisper.cpp` `large-v3-turbo`: fast unified-memory Metal execution. | Strong price-performance for self-hosted/local testing or Mac mini hosting, though less standard for elastic EU cloud deployment than Linux + NVIDIA GPU. |

**Zero-Storage Privacy Architecture:** Regardless of CPU or GPU, audio frames remain strictly in volatile RAM ring buffers, are never written to disk or object storage, and are discarded immediately after each finalized turn. The Node/Bun relay only keeps up to `MAX_HISTORY_ITEMS = 200` text turns in memory (`rooms` Map in `src/server.js`) with a 1-hour idle TTL (`ROOM_IDLE_TTL_MS`).

---

## 5. Concrete Architecture and Optimization Blueprint for Hearable

This blueprint aligns directly with `SPEC.md` (Phase 2: Optional Zero-Storage Streaming STT Relay) and `src/server.js`:

### 5.1 End-to-End Pipeline

```text
[Phone /sender: AudioWorklet]
   │  getUserMedia({ noiseSuppression: true, echoCancellation: true, autoGainControl: ... })
   │  Resample to 16 kHz mono PCM16 (20-32 ms frames = 640-1024 bytes)
   ▼
[WebSocket /ws-stt?room=...&pin=...&lang=nl|en&enhance=0|1] (Binary frames)
   │
   ▼
[Node/Bun Relay (src/server.js)] ──► Authenticates room + PIN + !locked
   │                                  Proxies binary frames in-memory to local STT worker
   ▼
[Python/C++ STT Microservice (localhost Unix socket or internal WS)]
   ├─ 1. Silero VAD v5 ONNX (512 samples / 31.25 ms, RTF < 0.01)
   │     └─ Emits { speaking: true/false } immediately on voice onset/offset
   ├─ 2. Optional GTCRN ONNX Denoiser (16 kHz, 16 ms hop, RTF ~0.07) [if enhance=1]
   └─ 3. Streaming / Chunked STT Engine:
         ├─ Hetzner CPU path: `parakeet-tdt-0.6b-v3` (ONNX INT8 via sherpa-onnx / NeMo streaming)
         │   OR `faster-whisper` (`small`, `int8`, `condition_on_previous_text=False`)
         └─ GPU upgrade path: `faster-whisper` (`large-v3-turbo`, `int8_float16`)
             with `SimulStreaming` (`AlignAtt`) or `LocalAgreement`
   │
   ▼
[Relay Broadcasts JSON to Room (/ws)]
   ├─ { type: "speaking", naam, speaking: true|false }        (not stored in history)
   └─ { type: "result", naam, tekst, isFinal: false|true }    (final turns stored in RAM history)
```

### 5.2 Required Changes to `src/server.js`

Inspecting `src/server.js` reveals three specific constraints to update when adding `/ws-stt`:
1. **Upgrade routing (`server.on('upgrade')`, line 288):** Currently rejects any path other than `url.pathname === '/ws'`. Extend this to accept `/ws-stt` (reusing the exact same `roomId`, `pin`, and `!room.locked` validation used for `sender` sockets).
2. **Payload limit (`MAX_PAYLOAD_BYTES`, line 14):** Currently `16 * 1024` (16 KB). Binary 16 kHz PCM16 frames of 32 ms are 1,024 bytes (well under 16 KB), so keeping 16 KB is safe and protects against oversized frames.
3. **JSON vs. Binary dispatch (`wss.on('connection')`, line 350):** For `/ws-stt` connections, forward raw binary `Buffer` frames (`isBinary === true`) to the per-connection STT worker stream instead of calling `data.toString()` + `JSON.parse()`, and pipe the worker's `{ speaking, isFinal, tekst }` events through `recordHistoryIfFinal()` and `broadcast()` so host screens (`/r/:roomId`) require **zero protocol changes**.

### 5.3 Phased Rollout for Hetzner CPU VPS

1. **Immediate (No GPU needed):** Keep `onnx-community/whisper-tiny` in-browser (`SPEC.md` Phase 1) as the offline/zero-server-CPU default, and deploy a single-node CPU `/ws-stt` worker on Hetzner using **Silero VAD v5 + optional GTCRN + `faster-whisper` `small` (`int8`)** (or `parakeet-tdt-0.6b-v3` ONNX INT8) behind a `"Fast (Server)"` mode toggle on `/sender` with an explicit privacy notice.
2. **Noisy-room hardening:** Enforce `condition_on_previous_text=False`, `no_speech_threshold=0.6`, `compression_ratio_threshold=2.4`, and explicit room `language` (`nl` or `en`) to eliminate babble hallucinations.
3. **Scale-up (When concurrency grows):** Move the STT worker container to an EU NVIDIA GPU node running `WhisperLiveKit` (`SimulStreaming` + `faster-whisper` `large-v3-turbo` `int8_float16`), keeping the `src/server.js` `/ws-stt` proxy and `/ws` broadcast contract unchanged.
