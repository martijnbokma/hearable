"""GTCRN neural speech denoiser (16 kHz, streaming ONNX).

Wraps the official GTCRN streaming graph (~48K params, RTF ~0.07 on one
CPU core). The model consumes one 256-sample STFT hop at a time and keeps
its temporal context in three cache tensors that are threaded between
calls. Enhancement is applied per utterance with a fresh zero state, so
denoised output depends only on the utterance audio itself.

Model: https://github.com/Xiaobin-Rong/gtcrn (MIT), file mirrored from the
k2-fsa/sherpa-onnx speech-enhancement release, pinned by SHA-256.
"""

from __future__ import annotations

import hashlib
import logging
import os
import urllib.request

import numpy as np

GTCRN_URL = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
    "speech-enhancement-models/gtcrn_simple.onnx"
)
GTCRN_SHA256 = "e77603ac0c23dac3227dd2d7135b3a585cbee2679048aecfa886657d3ae1b534"

N_FFT = 512
HOP = 256

logger = logging.getLogger("hearable-stt.denoise")


def _sha256_ok(path: str) -> bool:
    if not os.path.exists(path):
        return False
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest() == GTCRN_SHA256


class GtcrnDenoiser:
    """Frame-at-a-time GTCRN inference with onnxruntime only."""

    def __init__(self, model_path: str) -> None:
        import onnxruntime
        import torch

        self._torch = torch
        self._window = torch.hann_window(N_FFT).pow(0.5)
        self._session = onnxruntime.InferenceSession(
            model_path, providers=["CPUExecutionProvider"]
        )

    def enhance(self, audio_f32: np.ndarray) -> np.ndarray:
        torch = self._torch
        x = torch.from_numpy(np.ascontiguousarray(audio_f32, dtype=np.float32))
        if x.numel() < N_FFT:
            x = torch.nn.functional.pad(x, (0, N_FFT - x.numel()))

        spec = torch.stft(x, N_FFT, HOP, N_FFT, self._window, return_complex=True)
        frames = torch.view_as_real(spec).numpy()  # [257, T, 2]
        out = np.empty_like(frames)

        conv_cache = np.zeros((2, 1, 16, 16, 33), dtype=np.float32)
        tra_cache = np.zeros((2, 3, 1, 1, 16), dtype=np.float32)
        inter_cache = np.zeros((2, 1, 33, 16), dtype=np.float32)

        for t in range(frames.shape[1]):
            enh, conv_cache, tra_cache, inter_cache = self._session.run(
                ["enh", "conv_cache_out", "tra_cache_out", "inter_cache_out"],
                {
                    "mix": frames[:, t : t + 1][None],
                    "conv_cache": conv_cache,
                    "tra_cache": tra_cache,
                    "inter_cache": inter_cache,
                },
            )
            out[:, t : t + 1] = enh[0]

        wav = torch.istft(
            torch.view_as_complex(torch.from_numpy(out)),
            N_FFT,
            HOP,
            N_FFT,
            self._window,
            length=x.numel(),
        )
        return wav.numpy().astype(np.float32)


def load_denoiser(cache_dir: str) -> GtcrnDenoiser:
    """Download (when missing) and load the pinned GTCRN ONNX model."""
    os.makedirs(cache_dir, exist_ok=True)
    path = os.path.join(cache_dir, "gtcrn_simple.onnx")
    if not _sha256_ok(path):
        tmp = path + ".tmp"
        logger.info("Downloading GTCRN denoise model to %s", path)
        urllib.request.urlretrieve(GTCRN_URL, tmp)
        if not _sha256_ok(tmp):
            os.unlink(tmp)
            raise RuntimeError("GTCRN download failed SHA-256 verification")
        os.replace(tmp, path)
    return GtcrnDenoiser(path)
