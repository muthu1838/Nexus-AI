import re

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_MULTI_SPACE_RE = re.compile(r"\s+")


def sanitize_text(value: str, preserve_newlines: bool = True) -> str:
    """Strip control characters and trim unsafe leading/trailing whitespace."""
    cleaned = _CONTROL_CHARS_RE.sub("", value).strip()
    if not preserve_newlines:
        cleaned = _MULTI_SPACE_RE.sub(" ", cleaned)
    return cleaned


def sanitize_handle(value: str) -> str:
    cleaned = sanitize_text(value, preserve_newlines=False).lower()
    if not cleaned.startswith("@"):
        cleaned = f"@{cleaned}"
    return cleaned
