"""Transcript post-processing filters for the STT sidecar.

Kept dependency-free so they can be unit tested without loading the
faster-whisper model or ONNX runtime.
"""

import re

HALLUCINATIONS = {
    "thank you.",
    "thank you",
    "thanks for watching.",
    "bedankt voor het kijken.",
    "ondertiteling ingediend door de amara.org gemeenschap",
}
BRACKETED_RE = re.compile(r"^(\[.*\]|\(.*\)|[.\s…♪♫]+)$")


def clean_transcript(text: str) -> str:
    cleaned = text.strip()
    if not cleaned:
        return ""
    if BRACKETED_RE.match(cleaned):
        return ""
    if cleaned.lower() in HALLUCINATIONS:
        return ""
    return cleaned
