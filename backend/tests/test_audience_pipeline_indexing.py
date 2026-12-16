import pytest

import app.services.audience_analysis_service as audience_service


def test_create_dataset_id_is_unique():
    first = audience_service.create_dataset_id("UC123")
    second = audience_service.create_dataset_id("UC123")
    assert first != second
    assert first.startswith("uc123_")


def test_explicit_dataset_id_is_preserved(monkeypatch):
    own_analysis = {
        "channel": {"channel_id": "UC123", "channel_name": "Own"},
        "videos": [],
        "niche_analysis": {"search_keywords": ["python"]},
    }
    monkeypatch.setattr(
        audience_service,
        "analyze_channel",
        lambda channel_input, max_videos, **kwargs: own_analysis,
    )
    monkeypatch.setattr(
        audience_service,
        "collect_channel_comments",
        lambda **kwargs: [],
    )
    monkeypatch.setattr(
        audience_service,
        "analyze_competitors",
        lambda **kwargs: ([], [], [], 0),
    )
    monkeypatch.setattr(
        audience_service,
        "preprocess_comments",
        lambda comments: type(
            "PreprocessResult",
            (),
            {
                "processed_comments": [],
                "statistics": type(
                    "Statistics",
                    (),
                    {"model_dump": lambda self, mode: {
                        "total_input_comments": 0,
                        "invalid_records": 0,
                        "unique_comment_records": 0,
                        "embedding_eligible_comments": 0,
                        "embedding_ineligible_comments": 0,
                        "own_comments": 0,
                        "competitor_comments": 0,
                        "noise_comments": 0,
                        "suspected_spam_comments": 0,
                        "duplicate_text_groups": 0,
                        "language_distribution": {},
                        "script_distribution": {},
                        "quality_flag_distribution": {},
                        "warnings": [],
                    }},
                )(),
            },
        )(),
    )
    monkeypatch.setattr(
        audience_service,
        "index_comments",
        lambda comments, dataset_id: {
            "dataset_id": dataset_id,
            "indexed_comments": 0,
            "skipped_comments": 0,
        },
    )

    result = audience_service.run_audience_analysis(
        "@own",
        dataset_id="snapshot_explicit",
    )

    assert result["dataset_id"] == "snapshot_explicit"
    assert result["indexing_statistics"]["dataset_id"] == "snapshot_explicit"
    assert result["status"] == "completed"


def test_model_or_indexing_failure_is_surface(monkeypatch):
    own_analysis = {
        "channel": {"channel_id": "UC123", "channel_name": "Own"},
        "videos": [],
        "niche_analysis": {"search_keywords": ["python"]},
    }
    monkeypatch.setattr(
        audience_service,
        "analyze_channel",
        lambda channel_input, max_videos, **kwargs: own_analysis,
    )
    monkeypatch.setattr(
        audience_service,
        "collect_channel_comments",
        lambda **kwargs: [],
    )
    monkeypatch.setattr(
        audience_service,
        "analyze_competitors",
        lambda **kwargs: ([], [], [], 0),
    )
    monkeypatch.setattr(
        audience_service,
        "preprocess_comments",
        lambda comments: type(
            "PreprocessResult",
            (),
            {
                "processed_comments": [],
                "statistics": type(
                    "Statistics",
                    (),
                    {"model_dump": lambda self, mode: {}},
                )(),
            },
        )(),
    )
    monkeypatch.setattr(
        audience_service,
        "index_comments",
        lambda comments, dataset_id: (_ for _ in ()).throw(
            RuntimeError("embedding model initialization failed")
        ),
    )

    with pytest.raises(RuntimeError, match="Embedding or vector indexing failed"):
        audience_service.run_audience_analysis("@own")
