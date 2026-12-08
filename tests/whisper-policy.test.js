import { describe, expect, test } from 'bun:test';

import {
  WASM_MODEL_ID,
  WEBGPU_MODEL_ID,
  WEBGPU_TURBO_MODEL_ID,
  isMobileClient,
  resolveWhisperDeviceOverride,
  selectWhisperModelCandidates,
} from '../public/whisper-policy.js';

const iphoneEnv = {
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  maxTouchPoints: 5,
  hardwareConcurrency: 6,
  deviceMemory: 4,
  webgpuAvailable: true,
  override: null,
};

const desktopEnv = {
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  maxTouchPoints: 0,
  hardwareConcurrency: 10,
  deviceMemory: 16,
  webgpuAvailable: true,
  override: null,
};

describe('whisper model selection policy', () => {
  test('mobile WebGPU clients use the WASM tiny model first and never try WebGPU', () => {
    expect(isMobileClient(iphoneEnv)).toBe(true);

    const candidates = selectWhisperModelCandidates(iphoneEnv);

    expect(candidates.length).toBe(1);
    expect(candidates[0]).toEqual({ id: WASM_MODEL_ID, device: 'wasm', dtype: 'q8' });
  });

  test('iPadOS desktop-mode user agents with touch are treated as mobile', () => {
    expect(isMobileClient({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
      maxTouchPoints: 5,
    })).toBe(true);
  });

  test('capable desktop WebGPU clients keep the existing turbo then small then tiny order', () => {
    const candidates = selectWhisperModelCandidates(desktopEnv);

    expect(candidates.map((candidate) => candidate.id)).toEqual([
      WEBGPU_TURBO_MODEL_ID,
      WEBGPU_MODEL_ID,
      WASM_MODEL_ID,
    ]);
    expect(candidates[0].device).toBe('webgpu');
    expect(candidates[1].device).toBe('webgpu');
    expect(candidates[2].device).toBe('wasm');
  });

  test('lower-powered desktop WebGPU clients keep small then tiny order', () => {
    const candidates = selectWhisperModelCandidates({
      ...desktopEnv,
      hardwareConcurrency: 4,
      deviceMemory: 4,
    });

    expect(candidates.map((candidate) => candidate.id)).toEqual([
      WEBGPU_MODEL_ID,
      WASM_MODEL_ID,
    ]);
  });

  test('desktop clients without WebGPU fall back directly to WASM tiny', () => {
    const candidates = selectWhisperModelCandidates({
      ...desktopEnv,
      webgpuAvailable: false,
    });

    expect(candidates).toEqual([{ id: WASM_MODEL_ID, device: 'wasm', dtype: 'q8' }]);
  });

  test('a valid query override wins over localStorage and invalid values are ignored', () => {
    expect(resolveWhisperDeviceOverride('?whisperDevice=wasm', 'webgpu')).toBe('wasm');
    expect(resolveWhisperDeviceOverride('?whisperDevice=bogus', 'webgpu')).toBe('webgpu');
    expect(resolveWhisperDeviceOverride('', 'bogus')).toBeNull();
  });

  test('the wasm override bypasses WebGPU even on desktop', () => {
    const candidates = selectWhisperModelCandidates({
      ...desktopEnv,
      override: 'wasm',
    });

    expect(candidates).toEqual([{ id: WASM_MODEL_ID, device: 'wasm', dtype: 'q8' }]);
  });
});
