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
            f"Failed to initialize embedding model "
            f"'{settings.embedding_model}'"
        ) from exc


def embed_text(text: str) -> np.ndarray:
    # Preserve backward compatibility for empty text
    if not text or not text.strip():
        return np.array([], dtype=np.float32)

    return embed_texts([text])[0]


def embed_texts(texts: Sequence[str]) -> np.ndarray:
    # Handle empty batches
    if len(texts) == 0:
        return np.empty((0, 0), dtype=np.float32)

    # Prevent incorrect mapping between texts and embeddings
    if any(not text or not text.strip() for text in texts):
        raise ValueError("Embedding texts cannot be empty")

    # Load or reuse the cached embedding model
    model = get_embedding_model()

    # Remove unnecessary whitespace
    clean_texts = [text.strip() for text in texts]

    # Generate normalized batch embeddings
    embeddings = model.encode(
        clean_texts,
        batch_size=32,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    # Ensure consistent data type and dimensions
    result = np.asarray(embeddings, dtype=np.float32)

    if result.ndim == 1:
        result = result.reshape(1, -1)

    return result