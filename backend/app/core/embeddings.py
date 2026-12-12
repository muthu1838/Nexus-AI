import hashlib
import math
import re

from openai import AsyncOpenAI

from app.core.config import settings
from app.core.exceptions import ValidationError
from app.core.logging import get_logger

logger = get_logger(__name__)

_TOKEN_RE = re.compile(r"[a-z0-9]+")


def compute_content_hash(text: str) -> str:
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()


def validate_embedding_dimensions(vector: list[float]) -> list[float]:
    expected = settings.OPENAI_EMBEDDING_DIMENSIONS
    if len(vector) != expected:
        raise ValidationError(
            f"Embedding dimension mismatch: expected {expected}, got {len(vector)} "
            f"for model '{settings.OPENAI_EMBEDDING_MODEL}'."
        )
    return vector


def _deterministic_semantic_vector(text: str, dims: int) -> list[float]:
    """Generate a deterministic, normalized feature-hashed vector when OpenAI API key is absent."""
    vec = [0.0] * dims
    tokens = _TOKEN_RE.findall(text.lower())
    if not tokens:
        vec[0] = 1.0
        return vec

    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dims
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign

    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = float(sum(float(x) * float(y) for x, y in zip(a, b, strict=False)))
    na = math.sqrt(sum(float(x) * float(x) for x in a))
    nb = math.sqrt(sum(float(y) * float(y) for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return float(max(0.0, min(1.0, dot / (na * nb))))


async def generate_embedding(text: str) -> tuple[list[float], str]:
    """Generate and dimension-validate an embedding using OpenAI or deterministic fallback."""
    cleaned = text.strip()
    if not cleaned:
        raise ValidationError("Cannot generate embedding for empty text")

    api_key = settings.OPENAI_API_KEY
    if api_key and not api_key.startswith("sk-your-"):
        try:
            client = AsyncOpenAI(api_key=api_key)
            resp = await client.embeddings.create(
                model=settings.OPENAI_EMBEDDING_MODEL,
                input=cleaned,
            )
            vec = validate_embedding_dimensions(list(resp.data[0].embedding))
            return vec, settings.OPENAI_EMBEDDING_MODEL
        except ValidationError:
            raise
        except Exception as exc:
            logger.warning("openai_embedding_fallback", error=str(exc))

    vec = validate_embedding_dimensions(
        _deterministic_semantic_vector(cleaned, settings.OPENAI_EMBEDDING_DIMENSIONS)
    )
    return vec, f"{settings.OPENAI_EMBEDDING_MODEL}:local-fallback"
