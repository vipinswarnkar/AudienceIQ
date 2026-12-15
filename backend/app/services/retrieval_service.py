from typing import Any

import numpy as np

from app.core.config import settings
from app.services.embedding_service import embed_text
from app.services.vector_store_service import get_comments_collection


class RetrievalValidationError(ValueError):
    pass


def build_retrieval_filter(
    dataset_id: str,
    filters: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise RetrievalValidationError("Dataset ID cannot be empty")
    if filters is not None and not isinstance(filters, dict):
        raise RetrievalValidationError("filters must be a dictionary")

    where: dict[str, Any] = {"dataset_id": dataset_id.strip()}
    if not filters:
        return where

    allowed_scalar_fields = {
        "source_type",
        "channel_id",
        "channel_name",
        "video_id",
        "video_title",
        "language",
        "script",
    }
    conditions: list[dict[str, Any]] = []

    for key, value in filters.items():
        if key in {"dataset_id", "dataset"}:
            continue

        if key in allowed_scalar_fields:
            if not isinstance(value, str) or not value.strip():
                raise RetrievalValidationError(
                    f"Filter '{key}' must be a nonempty string"
                )
            scalar_value = value.strip()
            if key == "source_type" and scalar_value not in {"own", "competitor"}:
                raise RetrievalValidationError(
                    "source_type must be 'own' or 'competitor'"
                )
            conditions.append({key: scalar_value})
            continue

        if key == "min_likes":
            if isinstance(value, bool) or not isinstance(value, (int, float)):
                raise RetrievalValidationError(
                    "min_likes must be numeric"
                )
            minimum = int(value)
            if minimum < 0:
                raise RetrievalValidationError(
                    "min_likes cannot be negative"
                )
            conditions.append({"like_count": {"$gte": minimum}})
            continue

        if key in {"date_from", "published_after", "start_date"}:
            if not isinstance(value, str) or not value.strip():
                raise RetrievalValidationError(
                    f"Filter '{key}' must be a nonempty string"
                )
            conditions.append({
                "published_at": {"$gte": value.strip()}
            })
            continue

        if key in {"date_to", "published_before", "end_date"}:
            if not isinstance(value, str) or not value.strip():
                raise RetrievalValidationError(
                    f"Filter '{key}' must be a nonempty string"
                )
            conditions.append({
                "published_at": {"$lte": value.strip()}
            })
            continue

        raise RetrievalValidationError(
            f"Unsupported retrieval filter '{key}'"
        )

    if not conditions:
        return where
    if len(conditions) == 1:
        return {
            "$and": [
                where,
                conditions[0],
            ]
        }
    return {
        "$and": [
            where,
            *conditions,
        ]
    }


def retrieve_comments(
    query: str,
    dataset_id: str,
    top_k: int = 10,
    filters: dict[str, Any] | None = None,
    similarity_threshold: float | None = None,
) -> dict[str, Any]:
    if not isinstance(query, str) or not query.strip():
        raise RetrievalValidationError("Query cannot be empty")
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise RetrievalValidationError("Dataset ID cannot be empty")
    if isinstance(top_k, bool) or not isinstance(top_k, int) or top_k <= 0:
        raise RetrievalValidationError("top_k must be a positive integer")
    if filters is not None and not isinstance(filters, dict):
        raise RetrievalValidationError("filters must be a dictionary")

    threshold = (
        settings.min_retrieval_similarity
        if similarity_threshold is None
        else similarity_threshold
    )
    if threshold is not None:
        if isinstance(threshold, bool) or not isinstance(threshold, (int, float)):
            raise RetrievalValidationError(
                "similarity_threshold must be numeric or null"
            )
        threshold = float(threshold)
        if threshold < -1.0 or threshold > 1.0:
            raise RetrievalValidationError(
                "similarity_threshold must be between -1 and 1"
            )

    dataset_id = dataset_id.strip()
    collection = get_comments_collection()

    if collection.count() == 0:
        return {
            "query": query,
            "dataset_id": dataset_id,
            "top_k": top_k,
            "retrieved_count": 0,
            "results": [],
            "warnings": ["The comments collection is empty"],
            "similarity_threshold": threshold,
        }

    query_embedding = embed_text(query.strip())

    if not isinstance(query_embedding, np.ndarray):
        query_embedding = np.asarray(query_embedding)
    if query_embedding.ndim != 1 or query_embedding.size <= 0:
        raise RuntimeError("Query embedding was not generated correctly")

    dataset_count = len(collection.get(
        where={"dataset_id": dataset_id},
        include=["metadatas"],
    ).get("ids", []))
    if dataset_count == 0:
        return {
            "query": query,
            "dataset_id": dataset_id,
            "top_k": top_k,
            "retrieved_count": 0,
            "results": [],
            "warnings": [f"No indexed records exist for dataset '{dataset_id}'"],
            "similarity_threshold": threshold,
        }

    where = build_retrieval_filter(dataset_id, filters)

    response = collection.query(
        query_embeddings=[query_embedding.tolist()],
        n_results=min(top_k, dataset_count),
        where=where,
        include=["documents", "metadatas", "distances"],
    )

    ids = response.get("ids", [[]])[0]
    documents = response.get("documents", [[]])[0]
    metadatas = response.get("metadatas", [[]])[0]
    distances = response.get("distances", [[]])[0]

    ranked_results = []
    for rank, (record_id, document, metadata, distance) in enumerate(
        zip(ids, documents, metadatas, distances),
        start=1,
    ):
        if distance is None:
            continue

        cosine_distance = float(distance)
        cosine_similarity = 1.0 - cosine_distance

        if threshold is not None and cosine_similarity < threshold:
            continue

        metadata = dict(metadata or {})
        ranked_results.append({
            "record_id": record_id,
            "comment_id": metadata.get("comment_id"),
            "document": document,
            "original_text": metadata.get("original_text") or document,
            "metadata": metadata,
            "cosine_distance": cosine_distance,
            "cosine_similarity": cosine_similarity,
            "rank": rank,
        })

    for rank, result in enumerate(ranked_results, start=1):
        result["rank"] = rank

    return {
        "query": query,
        "dataset_id": dataset_id,
        "top_k": top_k,
        "retrieved_count": len(ranked_results),
        "results": ranked_results,
        "warnings": [],
        "similarity_threshold": threshold,
    }
