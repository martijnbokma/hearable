import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';

const MODEL_ID = 'onnx-community/whisper-tiny';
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

async function loadModel() {
  if (transcriber) return transcriber;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const progress_callback = (info) => {
      if (info && typeof info.progress === 'number') {
        self.postMessage({
          type: 'progress',
          progress: Math.round(info.progress),
          file: info.file || ''
        });
      }
    };

    const webgpu = await hasWebGpu();
    if (webgpu) {
      try {
        transcriber = await pipeline('automatic-speech-recognition', MODEL_ID, {
          device: 'webgpu',
          dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
          progress_callback
        });
        return transcriber;
      } catch (e) {
        // Fall back to WASM if WebGPU initialization fails on this device.
      }
    }

    transcriber = await pipeline('automatic-speech-recognition', MODEL_ID, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback
    });
    return transcriber;
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

function isNoiseOrHallucination(text) {
  const cleaned = text.trim();
  if (!cleaned) return true;
  if (/^\[.*\]$/.test(cleaned) || /^\(.*\)$/.test(cleaned) || /^[.\s…♪♫]+$/.test(cleaned)) return true;
  const lower = cleaned.toLowerCase();
  return (
    lower === 'thank you.' ||
    lower === 'thank you' ||
    lower === 'thanks for watching.' ||
    lower === 'bedankt voor het kijken.' ||
    lower === 'ondertiteling ingediend door de amara.org gemeenschap'
  );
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
      const output = await pipe(msg.audio, {
        language: msg.language || 'dutch',
        task: 'transcribe'
      });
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
