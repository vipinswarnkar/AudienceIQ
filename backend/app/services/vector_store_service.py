import hashlib
import logging
from app.database.chroma_client import get_chroma_client
from app.services.embedding_service import embed_texts
from app.core.config import settings

import numpy as np


COLLECTION_NAME = "audience_comments"
INDEX_SCHEMA_VERSION = "audienceiq-comments-v1"


class IndexingCompatibilityError(RuntimeError):
    pass


logger = logging.getLogger(__name__)


def get_comments_collection():

    client = get_chroma_client()

    collection = client.get_or_create_collection(
        name=COLLECTION_NAME,
        configuration={
            "hnsw": {
                "space": "cosine"
            }
        },
        embedding_function=None,
        metadata={
            "embedding_model": settings.embedding_model,
            "index_schema_version": INDEX_SCHEMA_VERSION,
            "distance_metric": "cosine",
        },
    )

    return collection


def _get_collection_metadata(collection) -> dict:
    return dict(getattr(collection, "metadata", None) or {})


def _update_collection_metadata(
    collection,
    embedding_dimension: int | None,
) -> None:
    metadata = {
        "embedding_model": settings.embedding_model,
        "index_schema_version": INDEX_SCHEMA_VERSION,
        "distance_metric": "cosine",
    }
    if embedding_dimension is not None:
        metadata["embedding_dimension"] = embedding_dimension

    try:
        collection.modify(metadata=metadata)
    except (AttributeError, TypeError):
        raise IndexingCompatibilityError(
            "The installed ChromaDB collection cannot store compatibility metadata"
        )


def _validate_collection_compatibility(
    collection,
    embedding_dimension: int,
) -> None:
    metadata = _get_collection_metadata(collection)

    if not metadata:
        return

    model = metadata.get("embedding_model")
    schema_version = metadata.get("index_schema_version")
    metric = metadata.get("distance_metric")
    stored_dimension = metadata.get("embedding_dimension")

    if model not in (None, settings.embedding_model):
        raise IndexingCompatibilityError(
            f"Collection uses embedding model '{model}', "
            f"but '{settings.embedding_model}' is configured"
        )

    if schema_version not in (None, INDEX_SCHEMA_VERSION):
        raise IndexingCompatibilityError(
            f"Collection uses index schema '{schema_version}', "
            f"but '{INDEX_SCHEMA_VERSION}' is configured"
        )

    if metric not in (None, "cosine"):
        raise IndexingCompatibilityError(
            "Collection distance metric is not cosine"
        )

    if stored_dimension is not None and int(stored_dimension) != embedding_dimension:
        raise IndexingCompatibilityError(
            f"Collection embedding dimension is {stored_dimension}, "
            f"but the configured model produced {embedding_dimension}"
        )


def _record_metadata(comment: dict, dataset_id: str) -> dict:
    raw_metadata = {
        "dataset_id": dataset_id,
        "comment_id": comment.get("comment_id"),
        "document_type": f"{comment.get('source_type', 'own')}_comment",
        "channel_id": comment.get("channel_id"),
        "channel_name": comment.get("channel_name"),
        "video_id": comment.get("video_id"),
        "video_title": comment.get("video_title"),
        "video_url": comment.get("video_url"),
        "comment_url": comment.get("comment_url"),
        "source_type": comment.get("source_type"),
        "language": comment.get("language"),
        "script": comment.get("script"),
        "like_count": comment.get("like_count"),
        "reply_count": comment.get("reply_count"),
        "published_at": comment.get("published_at"),
        "updated_at": comment.get("updated_at"),
        "original_text": comment.get("original_text"),
        "text_hash": comment.get("text_hash"),
        "duplicate_text_count": comment.get("duplicate_text_count"),
        "truncated": bool(comment.get("truncated", False)),
        "praise_type": comment.get("praise_type"),
        "embedding_key": embedding_key(comment.get("embedding_text") or ""),
        "embedding_model": settings.embedding_model,
        "index_schema_version": INDEX_SCHEMA_VERSION,
    }

    metadata = {}
    for key, value in raw_metadata.items():
        if value is None:
            continue
        if isinstance(value, np.generic):
            value = value.item()
        metadata[key] = value
    return metadata


def delete_comments_dataset(dataset_id: str) -> dict:
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise ValueError("Dataset ID cannot be empty")

    dataset_id = dataset_id.strip()
    collection = get_comments_collection()

    existing = collection.get(
        where={"dataset_id": dataset_id},
        include=["metadatas"],
    )
    deleted_count = len(existing.get("ids", []))

    if deleted_count:
        collection.delete(
            where={"dataset_id": dataset_id},
        )

    from app.services.video_index_service import delete_video_dataset

    deleted_video_records = delete_video_dataset(dataset_id)
    return {
        "dataset_id": dataset_id,
        "deleted_records": deleted_count,
        "deleted_video_records": deleted_video_records,
        "remaining_collection_records": collection.count(),
    }


def get_indexing_stats(dataset_id: str | None = None) -> dict:
    collection = get_comments_collection()

    if dataset_id is not None:
        if not isinstance(dataset_id, str) or not dataset_id.strip():
            raise ValueError("Dataset ID cannot be empty")
        records = collection.get(
            where={"dataset_id": dataset_id.strip()},
            include=["metadatas"],
        )
        return {
            "dataset_id": dataset_id.strip(),
            "dataset_records": len(records.get("ids", [])),
            "collection_records": collection.count(),
            "collection_metadata": _get_collection_metadata(collection),
        }

    return {
        "dataset_id": None,
        "dataset_records": None,
        "collection_records": collection.count(),
        "collection_metadata": _get_collection_metadata(collection),
    }


def embedding_key(text: str) -> str:
    """Exact-text key used to reuse embeddings across analyses."""
    return hashlib.sha256(
        f"{settings.embedding_model}\n{text.strip()}".encode("utf-8")
    ).hexdigest()


def find_reusable_embeddings(collection, keys: list[str]) -> dict[str, list[float]]:
    """Return stored vectors for texts embedded in earlier analyses.

    Re-analyzing a channel mostly re-collects the same comments, so their
    vectors are copied instead of recomputed. Only records written with the
    same embedding model (enforced by the collection metadata check) and the
    exact same text share a key.
    """
    found: dict[str, list[float]] = {}
    unique_keys = list(dict.fromkeys(keys))
    for start in range(0, len(unique_keys), 500):
        batch = unique_keys[start:start + 500]
        try:
            records = collection.get(
                where={"embedding_key": {"$in": batch}},
                include=["embeddings", "metadatas"],
            )
        except Exception as exc:  # noqa: BLE001 - reuse is an optimization
            logger.warning("Embedding reuse lookup failed: %s", exc)
            return {}
        embeddings = records.get("embeddings")
        if embeddings is None:
            continue
        for metadata, vector in zip(records.get("metadatas") or [], embeddings):
            key = (metadata or {}).get("embedding_key")
            if key and key not in found and vector is not None:
                found[key] = list(vector)
    return found


def index_comments(
    comments: list[dict],
    dataset_id: str
) -> dict:
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise ValueError("Dataset ID cannot be empty")
    dataset_id = dataset_id.strip()

    if not isinstance(comments, list):
        raise ValueError("Comments must be provided as a list")

    eligible_comments = []
    invalid_records = 0
    duplicate_comment_ids = 0
    seen_comment_ids = set()

    for comment in comments:
        if not isinstance(comment, dict):
            invalid_records += 1
            continue

        comment_id = comment.get("comment_id")
        embedding_text = comment.get("embedding_text")

        if comment.get("embedding_eligible") is not True:
            continue
        if not isinstance(embedding_text, str) or not embedding_text.strip():
            continue
        if not isinstance(comment_id, str) or not comment_id.strip():
            invalid_records += 1
            continue

        comment_id = comment_id.strip()
        if comment_id in seen_comment_ids:
            duplicate_comment_ids += 1
            continue

        seen_comment_ids.add(comment_id)
        eligible_comments.append(comment)

    collection = get_comments_collection()
    collection_metadata = _get_collection_metadata(collection)

    if not eligible_comments:
        deletion = delete_comments_dataset(dataset_id)
        if not collection_metadata:
            existing = collection.count()
            if existing == 0:
                _update_collection_metadata(collection, embedding_dimension=None)
        return {
            "dataset_id": dataset_id,
            "total_comments": len(comments),
            "invalid_records": invalid_records,
            "duplicate_comment_ids": duplicate_comment_ids,
            "indexed_comments": 0,
            "skipped_comments": len(comments),
            "deleted_stale_records": deletion["deleted_records"],
            "embedding_dimension": None,
            "embedding_model": settings.embedding_model,
            "index_schema_version": INDEX_SCHEMA_VERSION,
        }

    documents = [
        comment["embedding_text"].strip()
        for comment in eligible_comments
    ]
    keys = [embedding_key(document) for document in documents]
    reusable = find_reusable_embeddings(collection, keys) if collection.count() else {}
    missing_positions = [
        position for position, key in enumerate(keys) if key not in reusable
    ]
    new_embeddings = (
        embed_texts([documents[position] for position in missing_positions])
        if missing_positions
        else None
    )
    if new_embeddings is not None and not isinstance(new_embeddings, np.ndarray):
        new_embeddings = np.asarray(new_embeddings)
    if new_embeddings is not None:
        if new_embeddings.ndim != 2:
            raise RuntimeError("Embeddings must be a two-dimensional array")
        if new_embeddings.shape[0] != len(missing_positions):
            raise RuntimeError("Embedding and document counts do not match")
        if new_embeddings.shape[1] <= 0:
            raise RuntimeError("Embedding dimension must be greater than zero")
    dimension = (
        new_embeddings.shape[1]
        if new_embeddings is not None and new_embeddings.ndim == 2
        else len(next(iter(reusable.values())))
    )
    embeddings = np.zeros((len(documents), dimension), dtype=np.float32)
    for position, key in enumerate(keys):
        if key in reusable:
            embeddings[position] = reusable[key]
    if new_embeddings is not None:
        if new_embeddings.ndim != 2 or new_embeddings.shape[0] != len(missing_positions):
            raise RuntimeError("Embedding and document counts do not match")
        for row, position in enumerate(missing_positions):
            embeddings[position] = new_embeddings[row]
    reused_count = len(documents) - len(missing_positions)

    if not isinstance(embeddings, np.ndarray):
        embeddings = np.asarray(embeddings)
    if embeddings.ndim != 2:
        raise RuntimeError("Embeddings must be a two-dimensional array")
    if embeddings.shape[0] != len(documents):
        raise RuntimeError("Embedding and document counts do not match")
    if embeddings.shape[1] <= 0:
        raise RuntimeError("Embedding dimension must be greater than zero")

    embedding_dimension = int(embeddings.shape[1])

    _validate_collection_compatibility(collection, embedding_dimension)

    deletion = delete_comments_dataset(dataset_id)

    remaining_records = collection.count()
    if not _get_collection_metadata(collection):
        if remaining_records == 0:
            _update_collection_metadata(collection, embedding_dimension)
        else:
            raise IndexingCompatibilityError(
                "Cannot add compatible metadata to a collection containing "
                "records from an unknown embedding configuration"
            )
    else:
        _update_collection_metadata(collection, embedding_dimension)

    ids = [
        f"{dataset_id}:{comment['comment_id'].strip()}"
        for comment in eligible_comments
    ]
    metadatas = [
        _record_metadata(comment, dataset_id)
        for comment in eligible_comments
    ]

    collection.upsert(
        ids=ids,
        documents=documents,
        embeddings=embeddings.tolist(),
        metadatas=metadatas,
    )

    indexed_records = len(eligible_comments)
    return {
        "dataset_id": dataset_id,
        "total_comments": len(comments),
        "invalid_records": invalid_records,
        "duplicate_comment_ids": duplicate_comment_ids,
        "indexed_comments": indexed_records,
        "reused_embeddings": reused_count,
        "skipped_comments": len(comments) - indexed_records,
        "deleted_stale_records": deletion["deleted_records"],
        "dataset_records": len(collection.get(
            where={"dataset_id": dataset_id},
            include=["metadatas"],
        ).get("ids", [])),
        "collection_records": collection.count(),
        "embedding_dimension": embedding_dimension,
        "embedding_model": settings.embedding_model,
        "index_schema_version": INDEX_SCHEMA_VERSION,
        "distance_metric": "cosine",
    }