import numpy as np
import pytest

import app.services.vector_store_service as vector_store


class FakeCollection:
    def __init__(self, metadata=None, records=None):
        self.metadata = metadata
        self.records = {
            record_id: {
                "document": record["document"],
                "embedding": record["embedding"],
                "metadata": dict(record["metadata"]),
            }
            for record_id, record in (records or {}).items()
        }

    def count(self):
        return len(self.records)

    def get(self, where=None, include=None):
        ids = []
        metadatas = []
        for record_id, record in self.records.items():
            metadata = record["metadata"]
            if where and metadata.get("dataset_id") != where.get("dataset_id"):
                continue
            ids.append(record_id)
            metadatas.append(metadata)
        return {"ids": ids, "metadatas": metadatas}

    def delete(self, where=None):
        ids_to_delete = [
            record_id
            for record_id, record in self.records.items()
            if not where
            or record["metadata"].get("dataset_id") == where.get("dataset_id")
        ]
        for record_id in ids_to_delete:
            del self.records[record_id]

    def upsert(self, ids, documents, embeddings, metadatas):
        for record_id, document, embedding, metadata in zip(
            ids, documents, embeddings, metadatas
        ):
            self.records[record_id] = {
                "document": document,
                "embedding": embedding,
                "metadata": dict(metadata),
            }

    def modify(self, metadata):
        self.metadata = dict(metadata)


def eligible_comment(comment_id="C1", text="Explain RAG"):
    return {
        "comment_id": comment_id,
        "embedding_eligible": True,
        "embedding_text": text,
        "channel_id": "UC1",
        "channel_name": "Example",
        "video_id": "V1",
        "video_title": "RAG Tutorial",
        "video_url": "https://www.youtube.com/watch?v=V1",
        "comment_url": "https://www.youtube.com/watch?v=V1&lc=C1",
        "source_type": "own",
        "language": "english",
        "script": "latin",
        "like_count": 5,
        "reply_count": 2,
        "published_at": "2026-12-10T10:30:00Z",
        "original_text": text,
        "text_hash": "a" * 64,
        "duplicate_text_count": 1,
        "truncated": False,
    }


def test_empty_dataset_deletes_stale_records(monkeypatch):
    collection = FakeCollection(
        metadata={
            "embedding_model": vector_store.settings.embedding_model,
            "index_schema_version": vector_store.INDEX_SCHEMA_VERSION,
            "distance_metric": "cosine",
            "embedding_dimension": 384,
        },
        records={
            "dataset_1:C1": {
                "document": "old",
                "embedding": [1.0] * 384,
                "metadata": {"dataset_id": "dataset_1"},
            }
        },
    )
    monkeypatch.setattr(vector_store, "get_comments_collection", lambda: collection)

    result = vector_store.index_comments([], "dataset_1")

    assert result["indexed_comments"] == 0
    assert result["deleted_stale_records"] == 1
    assert collection.count() == 0


def test_invalid_and_duplicate_records_are_skipped(monkeypatch):
    collection = FakeCollection(
        metadata={
            "embedding_model": vector_store.settings.embedding_model,
            "index_schema_version": vector_store.INDEX_SCHEMA_VERSION,
            "distance_metric": "cosine",
            "embedding_dimension": 3,
        }
    )
    monkeypatch.setattr(vector_store, "get_comments_collection", lambda: collection)
    monkeypatch.setattr(
        vector_store,
        "embed_texts",
        lambda texts: np.array([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]]),
    )

    result = vector_store.index_comments(
        [eligible_comment("C1"), eligible_comment("C1"), None, eligible_comment("C2")],
        "dataset_1",
    )

    assert result["invalid_records"] == 1
    assert result["duplicate_comment_ids"] == 1
    assert result["indexed_comments"] == 2
    assert result["dataset_records"] == 2


def test_repeatable_indexing_replaces_dataset(monkeypatch):
    collection = FakeCollection(
        metadata={
            "embedding_model": vector_store.settings.embedding_model,
            "index_schema_version": vector_store.INDEX_SCHEMA_VERSION,
            "distance_metric": "cosine",
            "embedding_dimension": 3,
        },
        records={
            "dataset_1:C-old": {
                "document": "old",
                "embedding": [1.0, 0.0, 0.0],
                "metadata": {"dataset_id": "dataset_1"},
            }
        },
    )
    monkeypatch.setattr(vector_store, "get_comments_collection", lambda: collection)
    monkeypatch.setattr(
        vector_store,
        "embed_texts",
        lambda texts: np.array([[1.0, 0.0, 0.0]]),
    )

    first = vector_store.index_comments([eligible_comment("C1")], "dataset_1")
    second = vector_store.index_comments([eligible_comment("C1")], "dataset_1")

    assert first["deleted_stale_records"] == 1
    assert second["deleted_stale_records"] == 1
    assert second["dataset_records"] == 1
    assert second["collection_records"] == 1


def test_embedding_dimension_mismatch_is_rejected(monkeypatch):
    collection = FakeCollection(
        metadata={
            "embedding_model": vector_store.settings.embedding_model,
            "index_schema_version": vector_store.INDEX_SCHEMA_VERSION,
            "distance_metric": "cosine",
            "embedding_dimension": 384,
        }
    )
    monkeypatch.setattr(vector_store, "get_comments_collection", lambda: collection)
    monkeypatch.setattr(
        vector_store,
        "embed_texts",
        lambda texts: np.array([[1.0, 0.0, 0.0]]),
    )

    with pytest.raises(vector_store.IndexingCompatibilityError):
        vector_store.index_comments([eligible_comment("C1")], "dataset_1")


def test_collection_metadata_preserves_model_and_schema(monkeypatch):
    collection = FakeCollection(
        metadata={
            "embedding_model": vector_store.settings.embedding_model,
            "index_schema_version": vector_store.INDEX_SCHEMA_VERSION,
            "distance_metric": "cosine",
        }
    )
    monkeypatch.setattr(vector_store, "get_comments_collection", lambda: collection)
    monkeypatch.setattr(
        vector_store,
        "embed_texts",
        lambda texts: np.array([[1.0, 0.0, 0.0]]),
    )

    vector_store.index_comments([eligible_comment("C1")], "dataset_1")

    assert collection.metadata["embedding_model"] == vector_store.settings.embedding_model
    assert collection.metadata["index_schema_version"] == vector_store.INDEX_SCHEMA_VERSION
    assert collection.metadata["embedding_dimension"] == 3
    assert collection.records["dataset_1:C1"]["metadata"]["embedding_model"] == (
        vector_store.settings.embedding_model
    )
