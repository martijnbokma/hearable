"""Optional post-correction pass for finalized transcripts.

A small local instruction-tuned LLM (GGUF via llama-cpp-python) fixes
punctuation, casing, and obvious misrecognitions on finalized utterances.
The model runs on the same node as the STT service, so transcript text
never leaves Hearable infrastructure. Disabled by default; enable with
STT_CORRECT=1. Correction failures always fall back to the raw text.
"""

from __future__ import annotations

import difflib
import logging
import re

from huggingface_hub import hf_hub_download

DEFAULT_REPO = "Qwen/Qwen2.5-3B-Instruct-GGUF"
DEFAULT_FILE = "qwen2.5-3b-instruct-q4_k_m.gguf"

SYSTEM_PROMPT = (
    "You clean up live speech-to-text transcripts. "
    "Fix only clear errors: punctuation, capitalization, misspelled names, "
    "and words that obviously do not fit the sentence. "
    "Never translate, never change wording that is already correct, "
    "never add or remove words. When uncertain, keep the original word. "
    "Reply with only the corrected text."
)

logger = logging.getLogger("hearable-stt.correct")


def pick_correction(raw: str, corrected: str) -> str:
    """Return the correction when it looks sane, else the raw text."""
    cleaned = corrected.strip().strip('"').strip()
    cleaned = re.sub(r"^(corrected|correctie|text|tekst)\s*[:\-]\s*", "", cleaned, flags=re.I)
    if not cleaned:
        return raw
    ratio = len(cleaned) / max(len(raw.strip()), 1)
    if ratio < 0.4 or ratio > 1.8:
        return raw
    similarity = difflib.SequenceMatcher(
        None, raw.strip().lower(), cleaned.lower()
    ).ratio()
    if similarity < 0.55:
        return raw
    return cleaned


class TranscriptCorrector:
    def __init__(self, model_path: str, threads: int = 4, n_ctx: int = 1024) -> None:
        from llama_cpp import Llama

        self._llm = Llama(
            model_path=model_path,
            n_ctx=n_ctx,
            n_threads=threads,
            verbose=False,
        )

    def correct(self, text: str, lang: str, names: str = "") -> str:
        text = text.strip()
        if len(text) < 8:
            return text
        prompt = text
        if names:
            prompt = f"Participants: {names}\nTranscript: {text}"
        else:
            prompt = f"Transcript: {text}"
        try:
            out = self._llm.create_chat_completion(
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": prompt},
                ],
                max_tokens=min(384, len(text) + 64),
                temperature=0.0,
            )
            corrected = out["choices"][0]["message"]["content"] or ""
        except Exception:
            logger.exception("post-correction failed, keeping raw text")
            return text
        return pick_correction(text, corrected)


def load_corrector(
    cache_dir: str,
    repo: str = "",
    filename: str = "",
    threads: int = 4,
) -> TranscriptCorrector:
    path = hf_hub_download(
        repo_id=repo or DEFAULT_REPO,
        filename=filename or DEFAULT_FILE,
        cache_dir=cache_dir,
    )
    return TranscriptCorrector(path, threads=threads)
