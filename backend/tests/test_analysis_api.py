from fastapi.testclient import TestClient

from app.database.analysis_database import AnalysisRecord, AnalysisSessionLocal
from app.api.analyses import expire_stale_job
from datetime import datetime, timedelta, timezone
from app.core.config import settings
from app.main import app


client = TestClient(app)


def test_list_analyses_returns_paginated_shape():
    response = client.get("/api/analyses", params={"limit": 5, "offset": 0})
    assert response.status_code == 200
    body = response.json()
    assert body["limit"] == 5
    assert body["offset"] == 0
    assert isinstance(body["items"], list)
    assert isinstance(body["total"], int)


def test_unknown_analysis_returns_404():
    response = client.get("/api/analyses/not-real/status")
    assert response.status_code == 404


def test_expired_running_job_is_failed():
    record = AnalysisRecord(
        analysis_id="expired-test",
        dataset_id="expired-dataset",
        status="running",
        channel_input="@expired",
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
        updated_at=datetime.now(timezone.utc)
        - timedelta(seconds=settings.analysis_job_timeout_seconds + 1),
    )

    expire_stale_job(record)

    assert record.status == "failed"
    assert record.error_message
    assert record.warnings


def test_persisted_analysis_can_be_reopened():
    with AnalysisSessionLocal() as session:
        record = AnalysisRecord(
            analysis_id="test-analysis-1",
            dataset_id="test-dataset-1",
            status="completed",
            channel_input="@test",
            channel={"channel_name": "Test Channel"},
            niche_analysis={"primary_niche": "Testing"},
            competitors=[],
            recent_videos=[],
            raw_comments=[],
            processed_comments=[
                {
                    "comment_id": "C1",
                    "source_type": "own",
                    "language": "english",
                    "original_text": "Please make a tutorial",
                    "cleaned_text": "Please make a tutorial",
                    "embedding_eligible": True,
                    "is_noise": False,
                    "is_suspected_spam": False,
                    "like_count": 12,
                }
            ],
            statistics={"total_comments": 1},
            preprocessing_statistics={"embedding_eligible_comments": 1},
            indexing_statistics={"indexed_comments": 1},
            warnings=[],
        )
        session.merge(record)
        session.commit()

    detail = client.get("/api/analyses/test-analysis-1")
    assert detail.status_code == 200
    assert detail.json()["channel"]["channel_name"] == "Test Channel"

    comments = client.get(
        "/api/analyses/test-analysis-1/comments",
        params={"limit": 10, "offset": 0, "language": "english"},
    )
    assert comments.status_code == 200
    assert comments.json()["total"] == 1
    assert comments.json()["items"][0]["comment_id"] == "C1"

    statistics = client.get("/api/analyses/test-analysis-1/statistics")
    assert statistics.status_code == 200
    assert statistics.json()["own_audience_comments"] == 1
    assert statistics.json()["eligible_comments"] == 1
    assert statistics.json()["indexed_comments"] == 1
