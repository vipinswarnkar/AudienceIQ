from functools import lru_cache
from typing import Sequence

import numpy as np

from app.core.config import settings


@lru_cache(maxsize=1)
def get_embedding_model():
    try:
        from sentence_transformers import SentenceTransformer
    except ImportError as exc:
        raise RuntimeError(
            "sentence-transformers is not installed"
        ) from exc

    try:
        return SentenceTransformer(
            settings.embedding_model,
            device=settings.embedding_device,
        )
    except Exception as exc:
        raise RuntimeError(
            f"Failed to initialize embedding model '{settings.embedding_model}'"
        ) from exc


def embed_text(text: str) -> np.ndarray:
    if not text or not text.strip():
        return np.array([], dtype=np.float32)
    embedding = embed_texts([text])
    return embedding[0]


def embed_texts(texts: Sequence[str]) -> np.ndarray:
    clean_texts = [text.strip() for text in texts if text and text.strip()]
    if not clean_texts:
        return np.empty((0, 0), dtype=np.float32)

    model = get_embedding_model()
    embeddings = model.encode(
        clean_texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )
    result = np.asarray(embeddings, dtype=np.float32)
    if result.ndim == 1:
        result = result.reshape(1, -1)
    norms = np.linalg.norm(result, axis=1, keepdims=True)
    result = np.divide(
        result,
        norms,
        out=np.zeros_like(result),
        where=norms > 1e-12,
    )
    return result
