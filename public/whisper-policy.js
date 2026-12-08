export const WEBGPU_TURBO_MODEL_ID = 'onnx-community/whisper-large-v3-turbo';
export const WEBGPU_MODEL_ID = 'onnx-community/whisper-small';
export const WASM_MODEL_ID = 'onnx-community/whisper-tiny';

/**
 * @typedef {object} WhisperClientEnvironment
 * @property {string} [userAgent]
 * @property {number} [maxTouchPoints]
 * @property {number} [hardwareConcurrency]
 * @property {number} [deviceMemory]
 * @property {boolean} [webgpuAvailable]
 * @property {string|null} [override]
 */

/**
 * @param {string|null|undefined} value
 * @returns {'auto'|'wasm'|'webgpu'|null}
 */
export function normalizeWhisperDeviceOverride(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'auto' || normalized === 'wasm' || normalized === 'webgpu') {
    return normalized;
  }
  return null;
}

/**
 * Resolve the field-testing override. A valid query-string value wins; an
 * invalid query-string value does not block a valid stored value.
 * @param {string} search
 * @param {string|null|undefined} stored
 * @returns {'auto'|'wasm'|'webgpu'|null}
 */
export function resolveWhisperDeviceOverride(search, stored) {
  let queryValue = null;
  try {
    queryValue = new URLSearchParams(String(search || '')).get('whisperDevice');
  } catch (e) {
    queryValue = null;
  }
  return normalizeWhisperDeviceOverride(queryValue) || normalizeWhisperDeviceOverride(stored);
}

/**
 * @param {WhisperClientEnvironment} env
 * @returns {boolean}
 */
export function isMobileClient(env) {
  const userAgent = String(env && env.userAgent || '');
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)) return true;
  const maxTouchPoints = env && typeof env.maxTouchPoints === 'number' ? env.maxTouchPoints : 0;
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1;
}

/**
 * @param {WhisperClientEnvironment} env
 * @returns {boolean}
 */
export function prefersTurbo(env) {
  if (isMobileClient(env)) return false;
  const cores = env && typeof env.hardwareConcurrency === 'number' ? env.hardwareConcurrency : 0;
  const memory = env && typeof env.deviceMemory === 'number' ? env.deviceMemory : 0;
  return cores >= 8 || memory >= 8;
}

/**
 * Pick the model chain for this client. Mobile browsers may expose WebGPU,
 * but the large-model WebGPU path can take the whole browser tab down before
 * the WASM fallback has a chance to run, so mobile stays on the tiny WASM floor.
 * @param {WhisperClientEnvironment} env
 * @returns {Array<{ id: string, device: string, dtype: any }>}
 */
export function selectWhisperModelCandidates(env) {
  const input = env || {};
  const override = normalizeWhisperDeviceOverride(input.override);
  /** @type {Array<{ id: string, device: string, dtype: any }>} */
  const candidates = [];

  if (override === 'wasm') {
    candidates.push({ id: WASM_MODEL_ID, device: 'wasm', dtype: 'q8' });
    return candidates;
  }

  const mobile = isMobileClient(input);
  const useWebGpu = override === 'webgpu' || (!mobile && !!input.webgpuAvailable);

  if (useWebGpu) {
    if (prefersTurbo(input)) {
      candidates.push({
        id: WEBGPU_TURBO_MODEL_ID,
        device: 'webgpu',
        dtype: { encoder_model: 'fp16', decoder_model_merged: 'q4' }
      });
    }
    candidates.push({
      id: WEBGPU_MODEL_ID,
      device: 'webgpu',
      dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }
    });
  }

  candidates.push({ id: WASM_MODEL_ID, device: 'wasm', dtype: 'q8' });
  return candidates;
}
