"""Milestone 3 Channel DNA tests (synthetic channel metadata, mocked LLM)."""
import json

from app.services import channel_dna_service as dna
from app.services.llm_service import LLMError, MODEL_UNAVAILABLE

VIDEOS = [
    {"video_id": "V1", "title": "Budget Phone Review | Part 1", "duration": "PT12M", "view_count": 10000,
     "like_count": 500, "comment_count": 40, "published_at": "2026-01-01T00:00:00Z"},
    {"video_id": "V2", "title": "Budget Phone Review | Part 2", "duration": "PT11M", "view_count": 30000,
     "like_count": 900, "comment_count": 90, "published_at": "2026-01-08T00:00:00Z"},
    {"video_id": "V3", "title": "Top 5 camera phones under 20000", "duration": "PT9M", "view_count": 9000,
     "published_at": "2026-01-15T00:00:00Z"},
    {"video_id": "V4", "title": "Camera phones blind test", "duration": "PT45S", "view_count": 2000,
     "published_at": "2026-01-22T00:00:00Z"},
]


class FakeLlm:
    def __init__(self, outcome):
        self.outcome = outcome
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return type("R", (), {"content": self.outcome})()


def test_parse_iso_duration():
    assert dna.parse_iso_duration("PT1H2M3S") == 3723
    assert dna.parse_iso_duration("PT45S") == 45
    assert dna.parse_iso_duration("P1D") == 86400
    assert dna.parse_iso_duration(None) is None


def test_formats_series_and_topics_are_detected():
    formats = dna.detect_formats(VIDEOS)
    assert formats["per_video"]["V1"][0] == "review"
    assert formats["per_video"]["V3"] == ["listicle"]
    assert formats["per_video"]["V4"][0] == "short"
    series = dna.detect_series(VIDEOS)
    assert series[0]["video_ids"] == ["V1", "V2"]
    assert series[0]["numbered_episodes"] == 2
    topics = {topic["topic"] for topic in dna.recurring_topics(VIDEOS)}
    assert "budget phone" in topics and "camera phones" in topics


def test_relative_performance_uses_analyzed_median():
    performance = dna.relative_performance(VIDEOS)
    assert performance["median_views"] == 9500
    by_id = {row["video_id"]: row for row in performance["videos"]}
    assert by_id["V2"]["performance"] == "above_typical"
    assert by_id["V4"]["performance"] == "below_typical"
    assert by_id["V1"]["like_rate"] == 0.05


def test_llm_style_fields_are_labeled_and_used():
    reply = json.dumps({
        "creator_style": "Practical, comparison-driven reviews",
        "target_audience_hypotheses": ["Budget-conscious phone buyers"],
        "recurring_themes": ["value for money"],
        "content_language": "English",
        "limitations": "Titles only",
    })
    llm = FakeLlm(f"```json\n{reply}\n```")
    result, warnings = dna.build_channel_dna(
        {"channel_name": "Synthetic Tech"}, {"primary_niche": "Phones"}, VIDEOS, llm=llm
    )
    assert warnings == []
    assert result["inferred"]["creator_style"].startswith("Practical")
    assert result["inferred"]["style_source"].startswith("llm:")
    assert result["verified"]["videos_analyzed"] == 4
    assert result["verified"]["upload_cadence"]["median_days_between_uploads"] == 7.0
    assert any("not watched" in item for item in result["limitations"])
    assert "untrusted data" in llm.prompts[0]


def test_dna_falls_back_to_rules_when_llm_fails():
    llm = FakeLlm(LLMError(MODEL_UNAVAILABLE, "gone"))
    result, warnings = dna.build_channel_dna(
        {"channel_name": "Synthetic"}, {"primary_niche": "Phones", "content_style": "Reviews"}, VIDEOS, llm=llm
    )
    assert result["inferred"]["creator_style"] == "Reviews"
    assert result["inferred"]["style_source"] == "niche_detection"
    assert result["inferred"]["content_series"]
    assert "model_unavailable" in warnings[0]
