"""Milestone 8 content brief tests (synthetic analysis, mocked LLM)."""
import json
import uuid

import pytest
from fastapi.testclient import TestClient

import app.services.brief_service as brief_service
import app.services.rag_service as rag_service
from app.database.analysis_database import AnalysisRecord, AnalysisSessionLocal
from app.main import app
from app.services.llm_service import LLMError, TIMEOUT

OPPORTUNITY = {
    "opportunity_id": "O1", "suggested_title": "Things only backbenchers remember",
    "topic": "School memories", "content_format": "comedy_sketch",
    "audience_signal": "Shared memories", "expressed_emotion": "nostalgia",
    "underlying_interest": "School life", "evidence_basis": "inferred_audience_interest",
    "evidence_basis_label": "Inferred audience interest", "supporting_comment_count": 12,
    "supporting_comment_ids": ["c1", "c2"], "supporting_video_ids": ["V1"],
    "representative_comments": [{"comment_id": "c1", "text": "This reminded me of my school days"}],
    "evidence_limitations": "Inferred, not requested.",
}
BRIEF = {
    "titles": ["A", "B", "C"], "core_concept": "Concept", "target_audience_hypothesis": "Students (hypothesis)",
    "emotional_connection": "Nostalgia", "opening_hook": "Remember this?",
    "video_structure": [{"section": "Hook", "purpose": "p", "notes": "n"}],
    "key_points": ["k1"], "thumbnail_concept": "Thumb", "differentiation_angle": "Angle",
    "supporting_comment_count": 999,
}


class Llm:
    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return type("R", (), {"content": outcome})()


@pytest.fixture
def record():
    item = AnalysisRecord(
        analysis_id=str(uuid.uuid4()), dataset_id=f"brief-{uuid.uuid4().hex}", status="completed",
        channel_input="@brief", channel={}, niche_analysis={}, competitors=[], recent_videos=[],
        raw_comments=[], processed_comments=[], statistics={}, preprocessing_statistics={},
        indexing_statistics={}, warnings=[], opportunities={"opportunities": [OPPORTUNITY]},
        channel_dna={"inferred": {"primary_niche": "School comedy"}},
    )
    with AnalysisSessionLocal() as session:
        session.add(item)
        session.commit()
    yield item
    with AnalysisSessionLocal() as session:
        session.delete(session.get(AnalysisRecord, item.analysis_id))
        session.commit()


def test_brief_has_required_sections_and_programmatic_evidence(record):
    llm = Llm(json.dumps(BRIEF))
    entry = brief_service.generate_brief(record.analysis_id, "O1", llm=llm)
    brief = entry["current"]
    for field in brief_service.BRIEF_FIELDS:
        assert brief[field]
    assert len(brief["titles"]) == 3
    assert brief["supporting_evidence"]["supporting_comment_count"] == 12
    assert brief["supporting_evidence"]["example_comments"][0]["comment_id"] == "c1"
    assert "do not describe the idea as requested" in llm.prompts[0]
    # A second call returns the stored brief without another LLM call.
    again = brief_service.generate_brief(record.analysis_id, "O1", llm=Llm())
    assert again["current"]["version"] == 1


def test_template_brief_when_model_fails(record):
    entry = brief_service.generate_brief(record.analysis_id, "O1", llm=Llm(LLMError(TIMEOUT, "slow"), LLMError(TIMEOUT, "slow"), LLMError(TIMEOUT, "slow")))
    assert entry["current"]["generated_by"] == "template"
    assert entry["current"]["warnings"]


def test_refinement_creates_a_new_version(record):
    brief_service.generate_brief(record.analysis_id, "O1", llm=Llm(json.dumps(BRIEF)))
    revised = {**BRIEF, "titles": ["Funnier A", "Funnier B", "Funnier C"]}
    llm = Llm(json.dumps(revised))
    entry = brief_service.refine_brief(record.analysis_id, "O1", "Make it funnier", llm=llm)
    assert entry["current"]["version"] == 2
    assert entry["current"]["titles"][0] == "Funnier A"
    assert len(entry["versions"]) == 2
    assert "Make it funnier" in llm.prompts[0] and "CURRENT BRIEF" in llm.prompts[0]


def test_chat_message_refines_the_brief(record):
    brief_service.generate_brief(record.analysis_id, "O1", llm=Llm(json.dumps(BRIEF)))
    llm = Llm(json.dumps({**BRIEF, "titles": ["Hinglish A", "B", "C"]}))
    result = rag_service.run_rag("Rewrite the O1 brief in Hinglish", record.dataset_id, llm=llm)
    assert result["intent"] == "brief_refinement"
    assert result["brief"]["titles"][0] == "Hinglish A"
    assert "Hinglish A" in result["answer"]


def test_unknown_opportunity_returns_404(record):
    response = TestClient(app).post(f"/api/analyses/{record.analysis_id}/opportunities/O99/brief")
    assert response.status_code == 404


def test_insights_endpoint_returns_stored_intelligence(record):
    body = TestClient(app).get(f"/api/analyses/{record.analysis_id}/insights").json()
    assert body["opportunities"]["opportunities"][0]["opportunity_id"] == "O1"
    assert body["channel_dna"]["inferred"]["primary_niche"] == "School comedy"


@pytest.mark.parametrize(
    ("text", "expected"),
    [("Make the O2 brief funnier", "O2"), ("brief for o3: shorter intro", "O3"), ("What is O2?", None)],
)
def test_brief_request_parsing(text, expected):
    assert brief_service.parse_brief_request(text) == expected
