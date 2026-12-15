from functools import lru_cache
from pathlib import Path

import chromadb

from app.core.config import settings


@lru_cache(maxsize=1)
def get_chroma_client():

    storage_path = Path(settings.chroma_path)

    storage_path.mkdir(
        parents=True,
        exist_ok=True
    )

    client = chromadb.PersistentClient(
        path=str(storage_path)
    )

    return client