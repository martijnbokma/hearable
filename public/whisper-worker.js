import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const WEBGPU_TURBO_MODEL_ID = 'onnx-community/whisper-large-v3-turbo';
const WEBGPU_MODEL_ID = 'onnx-community/whisper-small';
const WASM_MODEL_ID = 'onnx-community/whisper-tiny';
let transcriber = null;
let loadingPromise = null;

async function hasWebGpu() {
  if (typeof navigator === 'undefined' || !navigator.gpu) return false;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    return !!adapter;
  } catch (e) {
    return false;
  }
}

function prefersTurbo() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
  const nav = /** @type {any} */ (navigator);
  const cores = nav.hardwareConcurrency || 0;
  const mem = nav.deviceMemory || 0;
  return cores >= 8 || mem >= 8;
}

function modelCandidates(webgpu) {
  const list = [];
  if (webgpu) {
    if (prefersTurbo()) {
      list.push({
        id: WEBGPU_TURBO_MODEL_ID,
        device: 'webgpu',
        dtype: { encoder_model: 'fp16', decoder_model_merged: 'q4' }
      });
    }
    list.push({
      id: WEBGPU_MODEL_ID,
      device: 'webgpu',
      dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }
    });
  }
  list.push({ id: WASM_MODEL_ID, device: 'wasm', dtype: 'q8' });
  return list;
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

    const webgpu = await hasWebGpu();
    let lastError = null;
    for (const candidate of modelCandidates(webgpu)) {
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
