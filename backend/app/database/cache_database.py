"""Small SQLite cache for YouTube API responses.

Re-analyzing a channel within the TTL reuses earlier API pages instead of
spending quota again. The cache is best-effort: any cache error is logged
and the live API is used.
"""
import hashlib
import json
import logging
import time
from pathlib import Path
from typing import Any

from sqlalchemy import Float, String, Text, create_engine, delete, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from app.core.config import settings

logger = logging.getLogger(__name__)


class CacheBase(DeclarativeBase):
    pass


class ApiCacheEntry(CacheBase):
    __tablename__ = "youtube_api_cache"

    cache_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    payload: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[float] = mapped_column(Float, nullable=False, index=True)


if settings.database_url.startswith("sqlite:///"):
    Path(settings.database_url.removeprefix("sqlite:///")).parent.mkdir(
        parents=True, exist_ok=True
    )

_connect_args = (
    {"check_same_thread": False, "timeout": 30}
    if settings.database_url.startswith("sqlite")
    else {}
)
cache_engine = create_engine(settings.database_url, connect_args=_connect_args)
CacheSessionLocal = sessionmaker(bind=cache_engine)
CacheBase.metadata.create_all(cache_engine)


def make_cache_key(operation: str, params: dict[str, Any]) -> str:
    raw = json.dumps({"op": operation, **params}, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def get_cached(cache_key: str) -> dict | None:
    ttl = settings.youtube_cache_ttl_seconds
    if ttl <= 0:
        return None
    try:
        with CacheSessionLocal() as session:
            entry = session.get(ApiCacheEntry, cache_key)
            if entry is None or time.time() - entry.created_at > ttl:
                return None
            return json.loads(entry.payload)
    except Exception as exc:  # noqa: BLE001 - cache is best-effort
        logger.warning("YouTube cache read failed: %s", exc)
        return None


def set_cached(cache_key: str, payload: dict) -> None:
    if settings.youtube_cache_ttl_seconds <= 0:
        return
    try:
        with CacheSessionLocal() as session:
            session.merge(ApiCacheEntry(
                cache_key=cache_key,
                payload=json.dumps(payload),
                created_at=time.time(),
            ))
            session.commit()
    except Exception as exc:  # noqa: BLE001
        logger.warning("YouTube cache write failed: %s", exc)


def purge_expired() -> int:
    cutoff = time.time() - max(settings.youtube_cache_ttl_seconds, 0)
    with CacheSessionLocal() as session:
        result = session.execute(
            delete(ApiCacheEntry).where(ApiCacheEntry.created_at < cutoff)
        )
        session.commit()
        return result.rowcount or 0


def cache_size() -> int:
    with CacheSessionLocal() as session:
        return len(session.scalars(select(ApiCacheEntry.cache_key)).all())
