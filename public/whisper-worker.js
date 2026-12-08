import {
  isMobileClient,
  resolveWhisperDeviceOverride,
  selectWhisperModelCandidates
} from './whisper-policy.js';

let transcriber = null;
let loadingPromise = null;
let transformersPromise = null;

function loadTransformers() {
  if (!transformersPromise) {
    transformersPromise = import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2').catch((err) => {
      transformersPromise = null;
      throw err;
    });
  }
  return transformersPromise;
}

function getClientEnvironment(webgpuAvailable) {
  const nav = typeof navigator !== 'undefined' ? /** @type {any} */ (navigator) : null;
  const search = typeof self !== 'undefined' && self.location ? self.location.search : '';
  return {
    userAgent: nav && nav.userAgent || '',
    maxTouchPoints: nav && typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0,
    hardwareConcurrency: nav && typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 0,
    deviceMemory: nav && typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 0,
    webgpuAvailable: !!webgpuAvailable,
    override: resolveWhisperDeviceOverride(search, null)
  };
}

async function hasWebGpu() {
  if (typeof navigator === 'undefined' || !navigator.gpu) return false;
  const env = getClientEnvironment(false);
  if (env.override === 'wasm') return false;
  if (env.override !== 'webgpu' && isMobileClient(env)) return false;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    return !!adapter;
  } catch (e) {
    return false;
  }
}

async function loadModel() {
  if (transcriber) return transcriber;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    // v4 emits 'progress_total' (aggregate) alongside per-file 'progress'
    // events; once the aggregate exists, prefer it so the UI doesn't oscillate.
    let sawTotal = false;
    const progress_callback = (info) => {
      if (!info) return;
      if (info.status === 'progress_total') sawTotal = true;
      const progress = info.status === 'progress_total' || (!sawTotal && info.status === 'progress')
        ? info.progress
        : null;
      if (typeof progress === 'number') {
        self.postMessage({
          type: 'progress',
          progress: Math.round(progress),
          file: info.file || ''
        });
      }
    };

    const { pipeline } = await loadTransformers();
    const webgpu = await hasWebGpu();
    const environment = getClientEnvironment(webgpu);
    let lastError = null;
    for (const candidate of selectWhisperModelCandidates(environment)) {
      try {
        transcriber = await pipeline('automatic-speech-recognition', candidate.id, {
          device: candidate.device,
          dtype: candidate.dtype,
          progress_callback
        });
        self.postMessage({ type: 'model', model: candidate.id, device: candidate.device });
        return transcriber;
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError || new Error('No usable STT backend');
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

function hasRepetitionLoop(text) {
  const words = text.toLowerCase().replace(/[^\w\u00C0-\u024F\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length < 6) return false;
  for (let n = 1; n <= 3; n++) {
    if (words.length < n * 3) continue;
    for (let start = 0; start <= words.length - n * 3; start++) {
      const gram = words.slice(start, start + n).join(' ');
      let repeats = 1;
      let pos = start + n;
      while (pos + n <= words.length && words.slice(pos, pos + n).join(' ') === gram) {
        repeats += 1;
        pos += n;
      }
      if (repeats >= 3) return true;
    }
  }
  return false;
}

const KNOWN_HALLUCINATIONS = new Set([
  'thank you',
  'thanks for watching',
  'thank you for watching',
  'bye',
  'you',
  'subtitles by',
  'bedankt voor het kijken',
  'dank u wel',
  'abonneer je op ons kanaal',
  'ondertiteling ingediend door de amara.org gemeenschap'
]);

function isNoiseOrHallucination(text) {
  const cleaned = text.trim();
  if (!cleaned) return true;
  if (/^\[.*\]$/.test(cleaned) || /^\(.*\)$/.test(cleaned) || /^[.\s…♪♫!?,-]+$/.test(cleaned)) return true;
  const normalized = cleaned.toLowerCase().replace(/[.!?]+$/g, '').trim();
  if (KNOWN_HALLUCINATIONS.has(normalized)) return true;
  return hasRepetitionLoop(cleaned);
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function') {
  self.addEventListener('message', async (event) => {
    const msg = event.data;
    if (!msg) return;

    if (msg.type === 'load') {
      try {
        await loadModel();
        self.postMessage({ type: 'ready' });
      } catch (err) {
        self.postMessage({ type: 'error', message: err && err.message ? err.message : 'Model load failed' });
      }
      return;
    }

    if (msg.type === 'transcribe') {
      try {
        const pipe = await loadModel();
        const genOpts = /** @type {any} */ ({
          language: msg.language || 'dutch',
          task: 'transcribe',
          no_repeat_ngram_size: 3
        });
        if (msg.prompt && typeof pipe.tokenizer === 'function') {
          const enc = pipe.tokenizer(msg.prompt, { add_special_tokens: false });
          const ids = enc && enc.input_ids ? Array.from(enc.input_ids.data, Number) : null;
          if (ids && ids.length) genOpts.prompt_ids = ids;
        }
        const output = await pipe(msg.audio, genOpts);
        const text = output && typeof output.text === 'string' ? output.text.trim() : '';
        if (!isNoiseOrHallucination(text)) {
          self.postMessage({ type: 'result', text });
        } else {
          self.postMessage({ type: 'result', text: '' });
        }
      } catch (err) {
        self.postMessage({ type: 'error', message: err && err.message ? err.message : 'Transcription failed' });
      }
    }
  });
}
