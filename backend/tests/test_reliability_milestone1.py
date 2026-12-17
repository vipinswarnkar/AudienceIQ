"""Milestone 1 reliability tests. All external services are mocked; every
comment and channel below is a synthetic fixture."""
import json
import threading
import time
import uuid

import pytest
from fastapi.testclient import TestClient
from googleapiclient.errors import HttpError

import app.api.analyses as analyses_api
import app.services.audience_analysis_service as audience_service
import app.services.comment_service as comment_service
import app.services.llm_service as llm_service
import app.services.niche_service as niche_service
import app.services.rag_service as rag_service
from app.core.config import settings
from app.database.analysis_database import AnalysisRecord, AnalysisSessionLocal
from app.main import app


# ---------------------------------------------------------------- helpers


class StatusError(Exception):
    """Mimics an OpenAI SDK error that carries an HTTP status code."""

    def __init__(self, status_code, message):
        super().__init__(message)
        self.status_code = status_code


class NotFoundError(StatusError):
    def __init__(self, message="The model `free-model` does not exist or is no longer available"):
        super().__init__(404, message)


class RateLimitError(StatusError):
    def __init__(self):
        super().__init__(429, "Rate limit reached")


class AuthenticationError(StatusError):
    def __init__(self):
        super().__init__(401, "Invalid API key")


class APITimeoutError(Exception):
    pass


class ScriptedLlm:
    """Returns or raises the scripted outcomes in order."""

    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return type("Response", (), {"content": outcome})()


def _record(**overrides):
    values = dict(
        analysis_id=str(uuid.uuid4()),
        dataset_id=f"test-{uuid.uuid4().hex}",
        status="completed",
        channel_input="@synthetic",
        channel={},
        niche_analysis={},
        competitors=[],
        recent_videos=[],
        raw_comments=[],
        processed_comments=[],
        statistics={},
        preprocessing_statistics={},
        indexing_statistics={},
        warnings=[],
    )
    values.update(overrides)
    return AnalysisRecord(**values)


@pytest.fixture
def saved_records():
    created = []

    def save(**overrides):
        record = _record(**overrides)
        with AnalysisSessionLocal() as session:
            session.add(record)
            session.commit()
        created.append(record.analysis_id)
        return record

    yield save
    with AnalysisSessionLocal() as session:
        for analysis_id in created:
            record = session.get(AnalysisRecord, analysis_id)
            if record:
                session.delete(record)
        session.commit()


# ---------------------------------------------------------------- LLM layer


@pytest.mark.parametrize(
    ("error", "kind"),
    [
        (NotFoundError(), llm_service.MODEL_UNAVAILABLE),
        (StatusError(400, "model xyz is no longer available on the free tier"), llm_service.MODEL_UNAVAILABLE),
        (RateLimitError(), llm_service.RATE_LIMITED),
        (AuthenticationError(), llm_service.AUTHENTICATION),
        (APITimeoutError("timed out"), llm_service.TIMEOUT),
        (StatusError(503, "upstream overloaded"), llm_service.PROVIDER_ERROR),
    ],
)
def test_llm_errors_are_classified(error, kind):
    assert llm_service.classify_llm_exception(error) == kind


def test_transient_llm_errors_are_retried_a_bounded_number_of_times(monkeypatch):
    monkeypatch.setattr(settings, "llm_max_retries", 2)
    llm = ScriptedLlm(RateLimitError(), APITimeoutError("slow"), "ok")
    assert llm_service.invoke_llm("hi", llm=llm).text == "ok"
    assert len(llm.prompts) == 3

    always_failing = ScriptedLlm(*[RateLimitError() for _ in range(10)])
    with pytest.raises(llm_service.LLMError) as error:
        llm_service.invoke_llm("hi", llm=always_failing)
    assert error.value.kind == llm_service.RATE_LIMITED
    assert len(always_failing.prompts) == 3


def test_retired_model_falls_back_to_configured_model_only(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "https://llm.invalid/v1")
    monkeypatch.setattr(settings, "llm_model", "retired-free-model")
    monkeypatch.setattr(settings, "llm_fallback_models", "backup-model")
    clients = {
        "retired-free-model": ScriptedLlm(NotFoundError()),
        "backup-model": ScriptedLlm("answer from backup"),
    }
    requested = []

    def fake_get_llm(model=None):
        requested.append(model)
        return clients[model]

    monkeypatch.setattr(llm_service, "get_llm", fake_get_llm)
    result = llm_service.invoke_llm("hi")
    assert result.text == "answer from backup"
    assert result.model == "backup-model"
    # A 404 is not retried on the same model, and no unlisted model is tried.
    assert requested == ["retired-free-model", "backup-model"]


def test_authentication_errors_do_not_fall_back(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "https://llm.invalid/v1")
    monkeypatch.setattr(settings, "llm_model", "primary")
    monkeypatch.setattr(settings, "llm_fallback_models", "backup")
    requested = []

    def fake_get_llm(model=None):
        requested.append(model)
        return ScriptedLlm(AuthenticationError())

    monkeypatch.setattr(llm_service, "get_llm", fake_get_llm)
    with pytest.raises(llm_service.LLMError) as error:
        llm_service.invoke_llm("hi")
    assert error.value.kind == llm_service.AUTHENTICATION
    assert requested == ["primary"]


def test_unconfigured_llm_raises_not_configured(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "")
    monkeypatch.setattr(settings, "llm_model", "")
    monkeypatch.setattr(settings, "llm_fallback_models", "")
    with pytest.raises(llm_service.LLMError) as error:
        llm_service.invoke_llm("hi")
    assert error.value.kind == llm_service.NOT_CONFIGURED


@pytest.mark.parametrize(
    "text",
    [
        '{"recommendations": []}',
        '```json\n{"recommendations": []}\n```',
        'Sure! Here you go:\n{"recommendations": []}\nHope this helps.',
    ],
)
def test_extract_json_tolerates_fences_and_prose(text):
    assert llm_service.extract_json(text) == {"recommendations": []}


def test_invalid_structured_response_is_retried_once():
    llm = ScriptedLlm("not json", '{"value": 1}')
    parsed, _ = llm_service.invoke_structured("prompt", llm_service.extract_json, llm=llm)
    assert parsed == {"value": 1}
    assert "could not be parsed" in llm.prompts[1]


def test_llm_health_endpoint_reports_unconfigured(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "")
    monkeypatch.setattr(settings, "llm_model", "")
    monkeypatch.setattr(settings, "llm_fallback_models", "")
    body = TestClient(app).get("/health/llm").json()
    assert body["configured"] is False
    assert body["ok"] is False


# ---------------------------------------------------------------- niche fallback


def test_niche_detection_falls_back_to_labeled_keywords_when_llm_fails(monkeypatch):
    def failing_detect(*args, **kwargs):
        raise llm_service.LLMError(llm_service.MODEL_UNAVAILABLE, "gone")

    monkeypatch.setattr(niche_service, "detect_niche", failing_detect)
    niche, warning = niche_service.detect_niche_with_fallback(
        "Synthetic Kitchen",
        "Quick vegetarian recipes",
        ["Paneer tikka in 10 minutes", "Easy paneer butter masala", "Paneer tikka air fryer"],
    )
    assert niche["source"] == niche_service.NICHE_SOURCE_HEURISTIC
    assert "paneer" in niche["search_keywords"] or "paneer tikka" in niche["search_keywords"]
    assert "model_unavailable" in warning


# ---------------------------------------------------------------- intent routing


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        # These were routed to the statistics path before Milestone 1.
        ("Suggest video ideas based on my comments", "content_recommendation"),
        ("Give me ideas that would get more views", "content_recommendation"),
        ("What should I create next?", "content_recommendation"),
        ("What do my viewers want next?", "content_recommendation"),
        ("Give me 10 video ideas", "content_recommendation"),
        # Explicit-request questions still need real request evidence.
        ("What topics are viewers asking for in the comments?", "audience_evidence"),
        ("What has my audience explicitly requested?", "audience_evidence"),
        ("How many likes did my videos get?", "numerical"),
        ("What is the average view count?", "numerical"),
    ],
)
def test_intent_routing_distinguishes_ideas_from_statistics(question, expected):
    assert rag_service.route_query_intent(question) == expected


# ---------------------------------------------------------------- recommendations


def _no_retrieval(monkeypatch, analysis):
    monkeypatch.setattr(rag_service, "load_analysis_context", lambda dataset_id: analysis)
    monkeypatch.setattr(rag_service, "ensure_existing_videos_indexed", lambda *args: None)
    monkeypatch.setattr(
        rag_service,
        "retrieve_evidence",
        lambda *args, **kwargs: {"warnings": [], "results": []},
    )


SYNTHETIC_ANALYSIS = {
    "channel": {"channel_name": "Synthetic Tech"},
    "niche_analysis": {
        "primary_niche": "Budget smartphones",
        "sub_niches": ["phone reviews", "camera tests"],
        "content_style": "Review",
    },
    "own_videos": [
        {"title": "Best phone under 15000", "view_count": 50000},
        {"title": "Camera test: budget vs flagship", "view_count": 90000},
    ],
    "competitors": [
        {"channel_name": "Rival Tech", "recent_videos": [{"title": "Top 5 budget phones", "view_count": 10}]},
    ],
}


def test_fenced_json_recommendations_are_parsed(monkeypatch):
    _no_retrieval(monkeypatch, SYNTHETIC_ANALYSIS)
    payload = {"recommendations": [{
        "title": "Budget phone battery myths",
        "topic": "Battery",
        "format": "Review",
        "description": "d",
        "why_it_fits": "w",
        "basis": "niche_based",
        "evidence_references": [],
    }]}
    llm = ScriptedLlm(f"```json\n{json.dumps(payload)}\n```")
    result = rag_service.run_rag("Suggest video ideas based on my comments", "dataset", llm=llm)
    assert result["intent"] == "content_recommendation"
    assert [item["title"] for item in result["recommendations"]] == ["Budget phone battery myths"]
    assert "No explicit viewer requests" in result["answer"]


def test_unsupported_demand_claim_is_relabeled_not_dropped(monkeypatch):
    _no_retrieval(monkeypatch, {"niche_analysis": {}})
    payload = {"recommendations": [{"title": "Idea", "basis": "audience_demand", "evidence_references": ["[C9]"]}]}
    result = rag_service.run_rag("Give me content ideas", "dataset", llm=ScriptedLlm(json.dumps(payload)))
    assert result["recommendations"][0]["basis"] == "niche_based"
    assert result["recommendations"][0]["evidence_references"] == []


def test_llm_outage_still_returns_labeled_template_ideas(monkeypatch):
    _no_retrieval(monkeypatch, SYNTHETIC_ANALYSIS)
    llm = ScriptedLlm(*[NotFoundError() for _ in range(5)])
    result = rag_service.run_rag("What should I create next?", "dataset", llm=llm)
    assert result["status"] == "degraded"
    assert result["recommendations"]
    assert {item["generated_by"] for item in result["recommendations"]} == {"template"}
    bases = {item["basis"] for item in result["recommendations"]}
    assert bases <= {"content_continuation", "competitor_inspired", "niche_based"}
    assert "audience_demand" not in bases
    # Competitor titles are referenced as a topic, never reused as our title.
    assert all(item["title"] != "Top 5 budget phones" for item in result["recommendations"])
    assert any("template-based" in warning for warning in result["warnings"])


def test_empty_model_answer_falls_back_to_templates(monkeypatch):
    _no_retrieval(monkeypatch, SYNTHETIC_ANALYSIS)
    result = rag_service.run_rag(
        "Give me content ideas", "dataset", llm=ScriptedLlm('{"recommendations": []}')
    )
    assert result["recommendations"]
    assert result["status"] == "degraded"


def test_explicit_request_question_points_to_idea_question(monkeypatch):
    _no_retrieval(monkeypatch, SYNTHETIC_ANALYSIS)
    llm = ScriptedLlm("Nobody asked for a specific video yet. My suggestions: ...")
    result = rag_service.run_rag("What has my audience requested?", "dataset", llm=llm)
    assert any("not audience evidence" in w for w in result["warnings"])
    assert any("What should I create next?" in p for p in llm.prompts)


# ---------------------------------------------------------------- collection


def _with_report(fake):
    def wrapper(video_id, max_comments, warning_callback=None):
        comments = fake(video_id, max_comments, warning_callback)
        return comments, {"video_id": video_id, "requested": max_comments,
                          "collected": len(comments), "status": "ok"}
    return wrapper


def test_parallel_collection_keeps_video_order_and_dedupes(monkeypatch):
    def fake_comments(video_id, max_comments, warning_callback=None):
        # Later videos answer first to prove ordering does not depend on timing.
        time.sleep({"V1": 0.05, "V2": 0.02, "V3": 0.0}[video_id])
        return [
            {"comment_id": f"{video_id}-1", "text": "a"},
            {"comment_id": "shared", "text": "b"},
        ]

    monkeypatch.setattr(comment_service, "get_video_comments_with_report", _with_report(fake_comments))
    progress = []
    comments = comment_service.collect_channel_comments(
        channel={"channel_id": "UC1", "channel_name": "Synthetic"},
        videos=[{"video_id": v, "title": v, "url": v} for v in ("V1", "V2", "V3")],
        progress_callback=lambda done, total: progress.append((done, total)),
        max_workers=3,
    )
    assert [comment["comment_id"] for comment in comments] == ["V1-1", "shared", "V2-1", "V3-1"]
    assert progress[-1] == (3, 3)


def _http_error(status, reason):
    response = type("Response", (), {"status": status, "reason": reason})()
    content = json.dumps({"error": {"errors": [{"reason": reason}]}}).encode()
    return HttpError(response, content)


def test_quota_error_stops_parallel_collection(monkeypatch):
    def fake_comments(video_id, max_comments, warning_callback=None):
        if video_id == "V2":
            raise _http_error(403, "quotaExceeded")
        return []

    monkeypatch.setattr(comment_service, "get_video_comments_with_report", _with_report(fake_comments))
    with pytest.raises(HttpError):
        comment_service.collect_channel_comments(
            channel={"channel_id": "UC1", "channel_name": "Synthetic"},
            videos=[{"video_id": v, "title": v, "url": v} for v in ("V1", "V2", "V3")],
            max_workers=3,
        )


def test_one_failing_video_does_not_stop_collection(monkeypatch):
    def fake_comments(video_id, max_comments, warning_callback=None):
        if video_id == "V2":
            raise _http_error(400, "processingFailure")
        return [{"comment_id": f"{video_id}-1", "text": "a"}]

    monkeypatch.setattr(comment_service, "get_video_comments_with_report", _with_report(fake_comments))
    warnings = []
    comments = comment_service.collect_channel_comments(
        channel={"channel_id": "UC1", "channel_name": "Synthetic"},
        videos=[{"video_id": v, "title": v, "url": v} for v in ("V1", "V2", "V3")],
        warning_callback=warnings.append,
        max_workers=3,
    )
    assert [comment["comment_id"] for comment in comments] == ["V1-1", "V3-1"]
    assert any("V2" in warning for warning in warnings)


# ---------------------------------------------------------------- pipeline checkpoint


def _collected():
    return {
        "channel": {"channel_id": "UC1", "channel_name": "Synthetic"},
        "niche_analysis": {"primary_niche": "Testing"},
        "own_videos": [],
        "competitors": [],
        "comments": [{"comment_id": "C1", "text": "hello", "source_type": "own"}],
        "statistics": {"total_comments": 1},
    }


def test_collected_data_is_checkpointed_before_indexing_fails(monkeypatch):
    monkeypatch.setattr(audience_service, "collect_audience_data", lambda *args, **kwargs: _collected())

    def failing_index(comments, dataset_id):
        raise RuntimeError("embedding model unavailable")

    monkeypatch.setattr(audience_service, "index_comments", failing_index)
    checkpoints = []
    stages = []
    with pytest.raises(audience_service.AnalysisStageError) as error:
        audience_service.run_audience_analysis(
            "@synthetic",
            dataset_id="checkpoint-test",
            checkpoint_callback=checkpoints.append,
            progress_callback=lambda message, stage=None, progress=None: stages.append(stage),
        )
    assert error.value.stage == "indexing"
    assert checkpoints and checkpoints[0]["comments"][0]["comment_id"] == "C1"
    assert stages[-1] == "indexing"


def test_failed_job_keeps_data_and_can_be_retried(monkeypatch, saved_records):
    record = saved_records(status="pending", channel_input="@retry-synthetic")
    analyses_api.running_jobs.add(record.analysis_id)
    monkeypatch.setattr(audience_service, "collect_audience_data", lambda *args, **kwargs: _collected())
    monkeypatch.setattr(
        audience_service,
        "index_comments",
        lambda comments, dataset_id: (_ for _ in ()).throw(RuntimeError("model down")),
    )
    analyses_api.run_analysis_job(record.analysis_id, record.dataset_id, "@retry-synthetic", 1, 1, 1, 1)

    client = TestClient(app)
    status = client.get(f"/api/analyses/{record.analysis_id}/status").json()
    assert status["status"] == "failed"
    assert status["failed_stage"] == "indexing"
    assert status["retryable"] is True
    with AnalysisSessionLocal() as session:
        assert session.get(AnalysisRecord, record.analysis_id).raw_comments[0]["comment_id"] == "C1"

    # Retry re-runs only the AI stages, using stored data and no YouTube calls.
    monkeypatch.setattr(
        audience_service,
        "index_comments",
        lambda comments, dataset_id: {"dataset_id": dataset_id, "indexed_comments": len(comments)},
    )
    monkeypatch.setattr(
        audience_service,
        "index_video_documents",
        lambda **kwargs: {"indexed_videos": 0},
    )
    threads = []
    monkeypatch.setattr(
        analyses_api,
        "_start_thread",
        lambda target, analysis_id, args: threads.append((target, args)),
    )
    response = client.post(f"/api/analyses/{record.analysis_id}/retry")
    assert response.status_code == 202
    target, args = threads[0]
    target(*args)
    final = client.get(f"/api/analyses/{record.analysis_id}").json()
    assert final["status"] == "completed"
    assert final["progress"] == 100
    assert final["indexing_statistics"]["indexed_comments"] == 1


def test_retry_without_stored_data_is_rejected(saved_records):
    record = saved_records(status="failed", failed_stage="channel")
    response = TestClient(app).post(f"/api/analyses/{record.analysis_id}/retry")
    assert response.status_code == 409


# ---------------------------------------------------------------- job management


def test_duplicate_analysis_for_running_channel_reuses_job(monkeypatch):
    started = []
    monkeypatch.setattr(
        analyses_api,
        "_start_thread",
        lambda target, analysis_id, args: started.append(analysis_id),
    )
    client = TestClient(app)
    channel = f"@dup{uuid.uuid4().hex[:8]}"
    try:
        first = client.post("/api/analyses", json={"channel_url": channel}).json()
        second = client.post(
            "/api/analyses", json={"channel_url": f"https://www.youtube.com/{channel.upper()}"}
        ).json()
        assert second["analysis_id"] == first["analysis_id"]
        assert second["reused_existing_job"] is True
        assert len(started) == 1
    finally:
        with AnalysisSessionLocal() as session:
            record = session.get(AnalysisRecord, first["analysis_id"])
            if record:
                session.delete(record)
                session.commit()
        analyses_api.running_jobs.discard(first["analysis_id"])


def test_concurrent_duplicate_requests_start_one_job(monkeypatch):
    started = []
    monkeypatch.setattr(
        analyses_api,
        "_start_thread",
        lambda target, analysis_id, args: started.append(analysis_id),
    )
    client = TestClient(app)
    channel = f"@race{uuid.uuid4().hex[:8]}"
    results = []

    def post():
        results.append(client.post("/api/analyses", json={"channel_url": channel}).json())

    threads = [threading.Thread(target=post) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    try:
        assert len(started) == 1
        assert len({result["analysis_id"] for result in results}) == 1
    finally:
        with AnalysisSessionLocal() as session:
            for analysis_id in {result["analysis_id"] for result in results}:
                record = session.get(AnalysisRecord, analysis_id)
                if record:
                    session.delete(record)
            session.commit()
        for analysis_id in started:
            analyses_api.running_jobs.discard(analysis_id)


def test_server_restart_marks_orphaned_jobs_failed_and_retryable(saved_records):
    with_data = saved_records(status="running", stage="indexing", raw_comments=[{"comment_id": "C1"}])
    without_data = saved_records(status="running", stage="own_comments")
    analyses_api.recover_interrupted_jobs()
    with AnalysisSessionLocal() as session:
        first = session.get(AnalysisRecord, with_data.analysis_id)
        second = session.get(AnalysisRecord, without_data.analysis_id)
        assert first.status == "failed" and first.failed_stage == "interrupted"
        assert analyses_api.is_retryable(first)
        assert second.status == "failed" and not analyses_api.is_retryable(second)


def test_history_list_omits_comment_payloads(saved_records):
    saved_records(processed_comments=[{"comment_id": "C1"}])
    body = TestClient(app).get("/api/analyses", params={"limit": 100}).json()
    assert all(item["processed_comments"] == [] for item in body["items"])


def test_comment_quality_filter_is_applied_server_side(saved_records):
    record = saved_records(processed_comments=[
        {"comment_id": "C1", "embedding_eligible": True, "is_noise": False},
        {"comment_id": "C2", "embedding_eligible": False, "is_noise": True},
    ])
    body = TestClient(app).get(
        f"/api/analyses/{record.analysis_id}/comments", params={"quality": "noise"}
    ).json()
    assert body["total"] == 1
    assert body["items"][0]["comment_id"] == "C2"
