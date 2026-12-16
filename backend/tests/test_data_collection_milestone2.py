"""Milestone 2 data-collection tests. YouTube and the embedding model are
mocked; every comment below is a synthetic fixture."""
import json
import uuid

import numpy as np
import pytest
from fastapi.testclient import TestClient
from googleapiclient.errors import HttpError

import app.api.analyses as analyses_api
import app.services.audience_analysis_service as audience_service
import app.services.rag_service as rag_service
import app.services.vector_store_service as vector_store
import app.services.youtube_service as youtube_service
from app.core.config import settings
from app.database.analysis_database import AnalysisRecord, AnalysisSessionLocal
from app.main import app
from app.services.preprocessing_service import (
    classify_praise,
    detect_language,
    preprocess_comment,
    preprocess_comments,
)


# ---------------------------------------------------------------- fake YouTube


def _item(comment_id, text=None):
    return {
        "snippet": {
            "topLevelComment": {
                "id": comment_id,
                "snippet": {
                    "textDisplay": text or f"Comment {comment_id}",
                    "likeCount": 0,
                    "publishedAt": "2026-01-01T00:00:00Z",
                    "updatedAt": "2026-01-01T00:00:00Z",
                },
            },
            "totalReplyCount": 0,
        },
    }


class FakeRequest:
    def __init__(self, outcome):
        self.outcome = outcome

    def execute(self, **kwargs):
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return self.outcome


class FakeYoutube:
    """Serves pages keyed by (order, pageToken); records every call."""

    def __init__(self, pages):
        self.pages = pages
        self.calls = []

    def commentThreads(self):
        return self

    def list(self, **kwargs):
        self.calls.append(kwargs)
        return FakeRequest(self.pages[(kwargs["order"], kwargs.get("pageToken"))])


def _http_error(status, reason):
    response = type("Response", (), {"status": status, "reason": reason})()
    return HttpError(response, json.dumps({"error": {"errors": [{"reason": reason}]}}).encode())


def test_duplicate_recent_pages_do_not_shrink_the_sample(monkeypatch):
    # The newest comments are the same ones relevance already returned. The
    # old sampler stopped short; the new one goes back to relevance.
    youtube = FakeYoutube({
        ("relevance", None): {"items": [_item(f"R{i}") for i in range(3)], "nextPageToken": "r2"},
        ("time", None): {"items": [_item("R0"), _item("R1"), _item("R2")]},
        ("relevance", "r2"): {"items": [_item(f"R{i}") for i in range(3, 10)]},
    })
    monkeypatch.setattr(youtube_service, "get_youtube_client", lambda: youtube)
    comments, report = youtube_service.get_video_comments_with_report(
        "V1", max_comments=6, recent_fraction=0.5
    )
    assert [c["comment_id"] for c in comments] == ["R0", "R1", "R2", "R3", "R4", "R5"]
    assert report["duplicates_skipped"] == 3
    assert report["by_strategy"] == {"relevance": 6, "time": 0}
    assert [call["order"] for call in youtube.calls] == ["relevance", "time", "relevance"]
    assert report["stop_reason"] == "limit_reached"


def test_page_budget_caps_quota_use(monkeypatch):
    pages = {("relevance", None): {"items": [_item("A")], "nextPageToken": "p1"}}
    for index in range(1, 20):
        pages[("relevance", f"p{index}")] = {
            "items": [_item("A")], "nextPageToken": f"p{index + 1}",
        }
    pages[("time", None)] = {"items": [_item("A")], "nextPageToken": "t1"}
    for index in range(1, 20):
        pages[("time", f"t{index}")] = {"items": [_item("A")], "nextPageToken": f"t{index + 1}"}
    youtube = FakeYoutube(pages)
    monkeypatch.setattr(youtube_service, "get_youtube_client", lambda: youtube)
    comments, report = youtube_service.get_video_comments_with_report(
        "V1", max_comments=50, max_pages=4
    )
    assert len(youtube.calls) == 4
    assert report["stop_reason"] == "page_budget_reached"
    assert len(comments) == 1


def test_small_video_reports_all_available_collected(monkeypatch):
    youtube = FakeYoutube({
        ("relevance", None): {"items": [_item("A"), _item("B")]},
        ("time", None): {"items": [_item("B"), _item("C")]},
    })
    monkeypatch.setattr(youtube_service, "get_youtube_client", lambda: youtube)
    comments, report = youtube_service.get_video_comments_with_report("V1", max_comments=50)
    assert [c["comment_id"] for c in comments] == ["A", "B", "C"]
    assert report["stop_reason"] == "all_available_comments_collected"
    assert {c["sampling_strategy"] for c in comments} == {"relevance", "time"}


def test_disabled_comments_are_reported(monkeypatch):
    youtube = FakeYoutube({("relevance", None): _http_error(403, "commentsDisabled")})
    monkeypatch.setattr(youtube_service, "get_youtube_client", lambda: youtube)
    warnings = []
    comments, report = youtube_service.get_video_comments_with_report(
        "V1", max_comments=10, warning_callback=warnings.append
    )
    assert comments == []
    assert report["status"] == "comments_disabled"
    assert warnings


def test_cached_pages_are_reused_without_api_calls(monkeypatch):
    monkeypatch.setattr(settings, "youtube_cache_ttl_seconds", 3600)
    video_id = f"cache-{uuid.uuid4().hex}"
    pages = {("relevance", None): {"items": [_item("A"), _item("B")]}, ("time", None): {"items": []}}
    first = FakeYoutube(pages)
    monkeypatch.setattr(youtube_service, "get_youtube_client", lambda: first)
    youtube_service.get_video_comments_with_report(video_id, max_comments=5)
    assert len(first.calls) == 2

    second = FakeYoutube({})
    monkeypatch.setattr(youtube_service, "get_youtube_client", lambda: second)
    comments, report = youtube_service.get_video_comments_with_report(video_id, max_comments=5)
    assert second.calls == []
    assert [c["comment_id"] for c in comments] == ["A", "B"]
    assert report["cached_pages"] == 2


# ---------------------------------------------------------------- statistics


def test_collection_statistics_are_computed_from_reports():
    reports = [
        {"video_id": "V1", "video_title": "One", "requested": 50, "collected": 50,
         "by_strategy": {"relevance": 38, "time": 12}, "duplicates_skipped": 4,
         "cross_video_duplicates": 0, "pages_fetched": 2, "cached_pages": 0,
         "status": "ok", "stop_reason": "limit_reached", "source_type": "own"},
        {"video_id": "V2", "video_title": "Two", "requested": 50, "collected": 7,
         "by_strategy": {"relevance": 5, "time": 2}, "duplicates_skipped": 3,
         "cross_video_duplicates": 1, "pages_fetched": 2, "cached_pages": 1,
         "status": "ok", "stop_reason": "all_available_comments_collected", "source_type": "own"},
        {"video_id": "V3", "video_title": "Three", "requested": 50, "collected": 0,
         "by_strategy": {"relevance": 0, "time": 0}, "duplicates_skipped": 0,
         "cross_video_duplicates": 0, "pages_fetched": 0, "cached_pages": 0,
         "status": "comments_disabled", "stop_reason": "comments_disabled", "source_type": "competitor"},
    ]
    combined = [{"comment_id": str(i), "source_type": "own"} for i in range(56)]
    stats = audience_service.build_collection_statistics(reports, combined, 50, ["w"])
    assert stats["requested_comments"] == 150
    assert stats["collected_comments"] == 57
    assert stats["unique_comments"] == 56
    assert stats["duplicates_removed_across_videos"] == 1
    assert stats["comments_by_strategy"] == {"relevance": 43, "time": 14}
    assert [v["video_id"] for v in stats["videos_with_disabled_comments"]] == ["V3"]
    assert [v["video_id"] for v in stats["videos_below_limit"]] == ["V2"]
    assert stats["api_pages_fetched"] == 4 and stats["api_pages_from_cache"] == 1
    assert "does not represent the whole audience" in stats["sample_note"]


def test_preprocessing_coverage_adds_eligible_and_skipped():
    stats = audience_service.add_preprocessing_coverage(
        {"collection": {"unique_comments": 10}},
        {"unique_comment_records": 10, "embedding_eligible_comments": 7,
         "suspected_spam_comments": 1, "noise_comments": 1,
         "quality_flag_distribution": {"emoji_only": 1}, "invalid_records": 0},
        {"indexed_comments": 7, "reused_embeddings": 5},
    )
    collection = stats["collection"]
    assert collection["eligible_comments"] == 7
    assert collection["skipped_comments"] == 3
    assert collection["skipped_breakdown"]["emoji_only_reactions"] == 1
    assert collection["reused_embeddings"] == 5


# ---------------------------------------------------------------- preprocessing


def _comment(comment_id, text, source_type="own"):
    return {"comment_id": comment_id, "video_id": "V1", "text": text, "source_type": source_type}


def test_emoji_reactions_are_kept_but_not_embedded():
    processed, _ = preprocess_comment(_comment("E1", "😂😂😂"))
    assert processed is not None
    assert processed.is_noise is False
    assert "emoji_only" in processed.quality_flags
    assert processed.embedding_eligible is False


@pytest.mark.parametrize(
    "text",
    ["Part 2?", "W", "Same 😭", "This reminded me of my school days",
     "Finally someone understands middle-class problems", "bhai ye toh meri life hai"],
)
def test_short_and_emotional_comments_are_kept(text):
    processed, _ = preprocess_comment(_comment("S1", text))
    assert processed.is_noise is False
    assert processed.is_suspected_spam is False
    assert processed.embedding_eligible is True


@pytest.mark.parametrize(
    ("text", "language"),
    [
        ("Please make part 2", "english"),
        ("Loved this video, very helpful", "english"),
        ("bhai bahut accha video tha", "hinglish"),
        ("Bhai RAG ka project banao", "hinglish"),
        ("भाई पूरा प्रोजेक्ट बनाओ", "hindi"),
    ],
)
def test_language_detection_no_longer_labels_please_as_hinglish(text, language):
    assert detect_language(text)["language"] == language


def test_hindi_text_is_preserved_verbatim():
    processed, _ = preprocess_comment(_comment("H1", "मुझे स्कूल के दिन याद आ गए"))
    assert processed.original_text == "मुझे स्कूल के दिन याद आ गए"
    assert processed.cleaned_text == "मुझे स्कूल के दिन याद आ गए"
    assert processed.language == "hindi"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Nice video bro", "generic_praise"),
        ("Awesome!!", "generic_praise"),
        ("bahut badhiya video bhai", "generic_praise"),
        ("Loved how you explained the retry logic", "specific_appreciation"),
        ("Great editing and background music", "specific_appreciation"),
        ("Kamaal ka editing", "specific_appreciation"),
        ("Please make part 2", None),
    ],
)
def test_generic_praise_is_separated_from_specific_appreciation(text, expected):
    assert classify_praise(text) == expected


def test_praise_distribution_is_reported():
    result = preprocess_comments([
        _comment("P1", "Nice video"),
        _comment("P2", "Loved the camera angles in the vlog"),
        _comment("P3", "Please make part 2"),
    ])
    assert result.statistics.praise_distribution == {
        "generic_praise": 1, "specific_appreciation": 1,
    }


def test_viewer_mentioning_subscribe_is_not_spam():
    processed, _ = preprocess_comment(_comment("V1", "I will subscribe to your channel, please make part 2"))
    assert processed.is_suspected_spam is False
    spam, _ = preprocess_comment(_comment("V2", "Sub4sub please visit my channel"))
    assert spam.is_suspected_spam is True


# ---------------------------------------------------------------- embedding reuse


def test_reanalysis_reuses_stored_embeddings(monkeypatch):
    embedded_batches = []

    def fake_embed(texts):
        embedded_batches.append(list(texts))
        return np.array([[float(len(text)), 1.0, 0.5] for text in texts], dtype=np.float32)

    monkeypatch.setattr(vector_store, "embed_texts", fake_embed)
    marker = uuid.uuid4().hex
    comments = [
        {"comment_id": f"C{i}-{marker}", "embedding_eligible": True,
         "embedding_text": f"synthetic comment {i} {marker}", "source_type": "own"}
        for i in range(3)
    ]
    first = vector_store.index_comments(comments, f"reuse-a-{marker}")
    assert first["reused_embeddings"] == 0

    extra = {"comment_id": f"C9-{marker}", "embedding_eligible": True,
             "embedding_text": f"brand new comment {marker}", "source_type": "own"}
    second = vector_store.index_comments(comments + [extra], f"reuse-b-{marker}")
    assert second["reused_embeddings"] == 3
    assert second["indexed_comments"] == 4
    assert embedded_batches[-1] == [f"brand new comment {marker}"]


# ---------------------------------------------------------------- RAG + API


def test_generic_praise_cannot_support_a_preference_idea(monkeypatch):
    monkeypatch.setattr(rag_service, "load_analysis_context", lambda dataset_id: {
        "niche_analysis": {"primary_niche": "Cooking"},
    })
    monkeypatch.setattr(rag_service, "ensure_existing_videos_indexed", lambda *args: None)
    monkeypatch.setattr(rag_service, "retrieve_evidence", lambda *args, **kwargs: {
        "warnings": [],
        "results": [{
            "record_id": "d:1", "comment_id": "c1", "original_text": "Nice video, love it",
            "cosine_similarity": 0.9, "cosine_distance": 0.1, "rank": 1,
            "metadata": {"document_type": "own_comment", "source_type": "own",
                         "praise_type": "generic_praise"},
        }],
    })
    payload = {"recommendations": [{
        "title": "Idea", "basis": "audience_preference", "evidence_references": ["[C1]"],
    }]}

    class Llm:
        def invoke(self, prompt):
            return type("R", (), {"content": json.dumps(payload)})()

    result = rag_service.run_rag("Give me content ideas", "dataset", llm=Llm())
    assert result["recommendations"][0]["basis"] == "niche_based"


def test_custom_frontend_limits_reach_the_job(monkeypatch):
    captured = {}
    monkeypatch.setattr(
        analyses_api, "_start_thread",
        lambda target, analysis_id, args: captured.update(args=args),
    )
    channel = f"@limits{uuid.uuid4().hex[:8]}"
    body = TestClient(app).post("/api/analyses", json={
        "channel_url": channel, "preset": "standard", "max_videos": 7,
        "max_competitors": 2, "max_competitor_videos": 4, "max_comments_per_video": 33,
    }).json()
    try:
        assert captured["args"][3:] == (7, 2, 4, 33)
    finally:
        analyses_api.running_jobs.discard(body["analysis_id"])
        with AnalysisSessionLocal() as session:
            record = session.get(AnalysisRecord, body["analysis_id"])
            if record:
                session.delete(record)
                session.commit()


def test_standard_preset_defaults():
    from app.schemas.analysis import AnalysisCreateRequest
    request = AnalysisCreateRequest(channel_url="@standard")
    assert (request.max_videos, request.max_competitors,
            request.max_competitor_videos, request.max_comments_per_video) == (10, 3, 5, 50)
