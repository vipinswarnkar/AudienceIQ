import numpy as np
import pytest

import app.services.retrieval_service as retrieval_service
import app.services.video_index_service as video_index_service


class FakeCollection:
    def __init__(self, dataset_count=2, response=None):
        self.dataset_count = dataset_count
        self.response = response or {
            "ids": [["dataset:C2", "dataset:C1"]],
            "documents": [["second result", "first result"]],
            "metadatas": [[
                {"comment_id": "C2", "original_text": "second result"},
                {"comment_id": "C1", "original_text": "first result"},
            ]],
            "distances": [[0.20, 0.45]],
        }

    def count(self):
        return self.dataset_count

    def get(self, where=None, include=None):
        return {
            "ids": [f"dataset:C{i}" for i in range(1, self.dataset_count + 1)],
        }

    def query(self, **kwargs):
        where = kwargs["where"]
        if "$and" in where:
            assert where["$and"][0] == {"dataset_id": "dataset"}
        else:
            assert where == {"dataset_id": "dataset"}
        assert kwargs["n_results"] == 2
        return self.response


def test_empty_query_is_rejected():
    with pytest.raises(retrieval_service.RetrievalValidationError):
        retrieval_service.retrieve_comments("", "dataset")


def test_empty_dataset_id_is_rejected():
    with pytest.raises(retrieval_service.RetrievalValidationError):
        retrieval_service.retrieve_comments("What should I make?", "")


@pytest.mark.parametrize("top_k", [0, -1, 1.5, True])
def test_invalid_top_k_is_rejected(top_k):
    with pytest.raises(retrieval_service.RetrievalValidationError):
        retrieval_service.retrieve_comments("What should I make?", "dataset", top_k)


def test_empty_collection_returns_structured_empty_result(monkeypatch):
    class EmptyCollection(FakeCollection):
        def count(self):
            return 0

    monkeypatch.setattr(
        retrieval_service,
        "get_comments_collection",
        lambda: EmptyCollection(),
    )
    monkeypatch.setattr(
        retrieval_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0], dtype=np.float32),
    )

    result = retrieval_service.retrieve_comments(
        "What should I make?",
        "dataset",
    )

    assert result["retrieved_count"] == 0
    assert result["results"] == []
    assert result["warnings"]


def test_ranked_results_include_cosine_similarity(monkeypatch):
    collection = FakeCollection()
    monkeypatch.setattr(
        retrieval_service,
        "get_comments_collection",
        lambda: collection,
    )
    monkeypatch.setattr(
        retrieval_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0], dtype=np.float32),
    )

    result = retrieval_service.retrieve_comments(
        "Explain RAG",
        "dataset",
        top_k=2,
    )

    assert result["retrieved_count"] == 2
    assert result["results"][0]["record_id"] == "dataset:C2"
    assert result["results"][0]["cosine_distance"] == 0.20
    assert result["results"][0]["cosine_similarity"] == 0.80
    assert result["results"][0]["rank"] == 1
    assert result["results"][1]["rank"] == 2


def test_similarity_threshold_filters_results(monkeypatch):
    collection = FakeCollection()
    monkeypatch.setattr(
        retrieval_service,
        "get_comments_collection",
        lambda: collection,
    )
    monkeypatch.setattr(
        retrieval_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0], dtype=np.float32),
    )

    result = retrieval_service.retrieve_comments(
        "Explain RAG",
        "dataset",
        top_k=2,
        similarity_threshold=0.70,
    )

    assert result["retrieved_count"] == 1
    assert result["results"][0]["comment_id"] == "C2"


def test_own_and_competitor_filters_are_built_independently(monkeypatch):
    captures = []

    class FilteringCollection(FakeCollection):
        def query(self, **kwargs):
            captures.append(kwargs["where"])
            return self.response

    collection = FilteringCollection()
    monkeypatch.setattr(retrieval_service, "get_comments_collection", lambda: collection)
    monkeypatch.setattr(
        retrieval_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0], dtype=np.float32),
    )

    own = retrieval_service.retrieve_comments(
        "Explain RAG",
        "dataset",
        top_k=2,
        filters={"source_type": "own"},
    )
    competitor = retrieval_service.retrieve_comments(
        "Explain RAG",
        "dataset",
        top_k=2,
        filters={"source_type": "competitor"},
    )

    assert own["retrieved_count"] == 2
    assert competitor["retrieved_count"] == 2
    assert {"source_type": "own"} in captures[0]["$and"]
    assert {"source_type": "competitor"} in captures[1]["$and"]


def test_caller_cannot_override_dataset_filter(monkeypatch):
    captures = []

    class IsolationCollection(FakeCollection):
        def query(self, **kwargs):
            captures.append(kwargs["where"])
            return self.response

    collection = IsolationCollection()
    monkeypatch.setattr(retrieval_service, "get_comments_collection", lambda: collection)
    monkeypatch.setattr(
        retrieval_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0], dtype=np.float32),
    )

    retrieval_service.retrieve_comments(
        "Explain RAG",
        "dataset_A",
        top_k=2,
        filters={"dataset_id": "dataset_B", "language": "hinglish"},
    )

    assert captures[0]["$and"][0] == {"dataset_id": "dataset_A"}
    assert {"dataset_id": "dataset_B"} not in captures[0]["$and"]
    assert {"language": "hinglish"} in captures[0]["$and"]


def test_combined_numeric_and_date_filters(monkeypatch):
    captures = []

    class CombinedCollection(FakeCollection):
        def query(self, **kwargs):
            captures.append(kwargs["where"])
            return self.response

    collection = CombinedCollection()
    monkeypatch.setattr(retrieval_service, "get_comments_collection", lambda: collection)
    monkeypatch.setattr(
        retrieval_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0], dtype=np.float32),
    )

    retrieval_service.retrieve_comments(
        "Explain RAG",
        "dataset",
        top_k=2,
        filters={
            "source_type": "own",
            "channel_id": "UC1",
            "video_id": "V1",
            "language": "hinglish",
            "min_likes": 10,
            "date_from": "2026-01-01T00:00:00Z",
            "date_to": "2026-12-31T23:59:59Z",
        },
    )

    conditions = captures[0]["$and"]
    assert {"dataset_id": "dataset"} in conditions
    assert {"source_type": "own"} in conditions
    assert {"channel_id": "UC1"} in conditions
    assert {"video_id": "V1"} in conditions
    assert {"language": "hinglish"} in conditions
    assert {"like_count": {"$gte": 10}} in conditions
    assert {"published_at": {"$gte": "2026-01-01T00:00:00Z"}} in conditions
    assert {"published_at": {"$lte": "2026-12-31T23:59:59Z"}} in conditions


def test_invalid_source_and_filter_are_rejected():
    with pytest.raises(retrieval_service.RetrievalValidationError):
        retrieval_service.build_retrieval_filter(
            "dataset",
            {"source_type": "unknown"},
        )
    with pytest.raises(retrieval_service.RetrievalValidationError):
        retrieval_service.build_retrieval_filter(
            "dataset",
            {"unsupported": "value"},
        )


def test_video_retrieval_is_scoped_to_dataset_and_source(monkeypatch):
    captures = []

    class VideoCollection:
        def get(self, where=None, include=None):
            captures.append(("get", where))
            return {"ids": ["dataset_A:competitor:video:V1"]}

        def query(self, **kwargs):
            captures.append(("query", kwargs["where"]))
            return {
                "ids": [["dataset_A:competitor:video:V1"]],
                "documents": [["Video title: Competitor tutorial"]],
                "metadatas": [[{
                    "dataset_id": "dataset_A",
                    "document_type": "competitor_video",
                    "source_type": "competitor",
                    "video_id": "V1",
                }]],
                "distances": [[0.1]],
            }

    monkeypatch.setattr(
        video_index_service,
        "get_videos_collection",
        lambda: VideoCollection(),
    )
    monkeypatch.setattr(
        retrieval_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0], dtype=np.float32),
    )

    result = retrieval_service.retrieve_knowledge(
        "competitor tutorials",
        "dataset_A",
        include_comments=False,
        source_type="competitor",
    )

    assert result["retrieved_count"] == 1
    assert {"dataset_id": "dataset_A"} == captures[0][1]
    query_filter = captures[1][1]
    assert {"dataset_id": "dataset_A"} in query_filter["$and"]
    assert {"source_type": "competitor"} in query_filter["$and"]
    assert {"dataset_id": "dataset_B"} not in query_filter["$and"]
