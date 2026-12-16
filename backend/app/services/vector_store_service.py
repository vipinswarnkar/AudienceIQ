from app.database.chroma_client import get_chroma_client
from app.services.embedding_service import embed_texts
from app.core.config import settings

import numpy as np


COLLECTION_NAME = "audience_comments"
INDEX_SCHEMA_VERSION = "audienceiq-comments-v1"


class IndexingCompatibilityError(RuntimeError):
    pass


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
    embeddings = embed_texts(documents)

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