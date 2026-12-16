"""Milestone 6 RAG upgrade tests (synthetic stored intelligence, mocked LLM)."""
import json
import uuid

import pytest

import app.services.rag_service as rag_service
from app.database.analysis_database import AnalysisRecord, AnalysisSessionLocal
from app.services.llm_service import LLMError, MODEL_UNAVAILABLE

ANALYSIS = {
    "channel": {"channel_name": "Synthetic School Comedy"},
    "niche_analysis": {"primary_niche": "School comedy"},
    "own_videos": [{"title": "Backbenchers on exam day", "view_count": 100}],
    "competitors": [],
    "channel_dna": {
        "inferred": {"creator_style": "Relatable sketches", "recurring_topics": [{"topic": "school life"}],
                     "content_formats": {"distribution": {"comedy_sketch": 4}}, "content_series": [],
                     "target_audience_hypotheses": ["Students"]},
        "top_performing_videos": [],
    },
    "audience_signals": {
        "theme_count": 1, "analyzed_comment_count": 40,
        "themes": [{
            "theme_id": "T1", "title": "School nostalgia", "expressed_emotion": "nostalgia",
            "audience_intent": "shared_memory", "underlying_interest": "School memories",
            "supporting_comment_count": 12, "distinct_video_count": 3, "source_type": "own",
            "representative_comments": [
                {"comment_id": "rc1", "text": "This reminded me of my school days", "source_type": "own",
                 "comment_url": "https://www.youtube.com/watch?v=V1&lc=rc1", "video_id": "V1"},
            ],
        }],
        "distributions": {
            "all": {"emotions": {"denominator": 40, "counts": {"nostalgia": 12, "amusement": 9}},
                    "intents": {"denominator": 40, "counts": {"explicit_content_request": 2}}},
            "own": {"emotions": {"denominator": 30, "counts": {"nostalgia": 11}}, "intents": {}},
            "competitor": {"emotions": {"denominator": 10, "counts": {"nostalgia": 1}}, "intents": {}},
        },
    },
    "opportunities": {"opportunities": [{
        "opportunity_id": "O1", "suggested_title": "Things only backbenchers remember",
        "topic": "School memories", "content_format": "comedy_sketch", "why_appeals": "Nostalgia",
        "why_fits_creator": "Fits the sketch format.", "audience_signal": "Shared memories",
        "evidence_basis": "inferred_audience_interest", "supporting_comment_count": 12,
        "opening_hook": "Remember this?", "differentiation_angle": "", "evidence_limitations": "Inferred.",
        "generated_by": "llm:test",
    }]},
}


class Llm:
    def __init__(self, outcome):
        self.outcome = outcome
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return type("R", (), {"content": self.outcome})()


@pytest.fixture
def stored(monkeypatch):
    monkeypatch.setattr(rag_service, "load_analysis_context", lambda dataset_id: ANALYSIS)
    monkeypatch.setattr(rag_service, "ensure_existing_videos_indexed", lambda *a: None)
    monkeypatch.setattr(rag_service, "retrieve_evidence", lambda *a, **k: {"warnings": [], "results": []})


@pytest.mark.parametrize(
    ("question", "intent"),
    [
        ("What does my audience emotionally connect with?", "audience_insight"),
        ("What experiences do my viewers relate to?", "audience_insight"),
        ("What frustrations appear repeatedly in my comments?", "audience_insight"),
        ("Turn my audience's feelings into 10 video ideas.", "content_recommendation"),
        ("Suggest content based on appreciation comments.", "content_recommendation"),
        ("What topics should I explore even if nobody requested them?", "content_recommendation"),
        ("What audience interests are underexplored in my uploads?", "content_recommendation"),
        ("How can I differentiate my content from competitors?", "competitor_analysis"),
        ("What has my audience explicitly requested?", "audience_evidence"),
        ("How many comments express nostalgia?", "numerical"),
    ],
)
def test_suggested_questions_route_to_the_right_strategy(question, intent):
    assert rag_service.route_query_intent(question) == intent


def test_insight_answers_use_themes_and_cite_representative_comments(stored):
    llm = Llm("Viewers connect with school nostalgia [C1].")
    result = rag_service.run_rag("What does my audience emotionally connect with?", "ds", llm=llm)
    assert result["intent"] == "audience_insight"
    assert result["citations"][0]["comment_id"] == "rc1"
    prompt = llm.prompts[0]
    assert "AUDIENCE THEMES" in prompt and "School nostalgia" in prompt
    assert "CHANNEL DNA" in prompt and "Relatable sketches" in prompt
    assert "PRECOMPUTED CONTENT OPPORTUNITIES" in prompt


def test_emotion_statistics_come_from_stored_counts(stored):
    llm = Llm("should not be called")
    result = rag_service.run_rag("How many comments express nostalgia?", "ds", llm=llm)
    assert result["answer"].startswith("12 of 40")
    assert "30.0%" in result["answer"]
    own = rag_service.run_rag("How many of my comments show nostalgia?", "ds", llm=llm)
    assert own["answer"].startswith("11 of 30")
    assert llm.prompts == []


def test_inferred_interest_basis_requires_a_cited_comment(stored):
    payload = {"recommendations": [
        {"title": "Backbencher memories", "basis": "inferred_interest", "evidence_references": ["[C1]"]},
        {"title": "Unsupported", "basis": "inferred_interest", "evidence_references": []},
    ]}
    result = rag_service.run_rag("Give me content ideas", "ds", llm=Llm(json.dumps(payload)))
    bases = [item["basis"] for item in result["recommendations"]]
    assert bases[0] == "inferred_interest"
    assert bases[1] != "inferred_interest"
    assert result["citations"][0]["comment_id"] == "rc1"


def test_stored_opportunities_are_used_when_the_model_is_down(stored):
    result = rag_service.run_rag(
        "What should I create next?", "ds", llm=Llm(LLMError(MODEL_UNAVAILABLE, "gone"))
    )
    assert result["recommendations"][0]["title"] == "Things only backbenchers remember"
    assert result["recommendations"][0]["basis"] == "inferred_interest"
    assert "12 supporting comments" in result["recommendations"][0]["why_it_fits"]


def test_context_never_mixes_datasets():
    """Stored intelligence is loaded per dataset_id from the database."""
    ids = []
    with AnalysisSessionLocal() as session:
        for name in ("alpha", "beta"):
            record = AnalysisRecord(
                analysis_id=str(uuid.uuid4()), dataset_id=f"iso-{name}-{uuid.uuid4().hex}",
                status="completed", channel_input=f"@{name}", channel={"channel_name": name},
                niche_analysis={}, competitors=[], recent_videos=[], raw_comments=[],
                processed_comments=[], statistics={}, preprocessing_statistics={},
                indexing_statistics={}, warnings=[],
                audience_signals={"themes": [{"theme_id": "T1", "title": f"{name} theme"}]},
            )
            session.add(record)
            ids.append((record.analysis_id, record.dataset_id))
        session.commit()
    try:
        alpha = rag_service.load_analysis_context(ids[0][1])
        beta = rag_service.load_analysis_context(ids[1][1])
        assert alpha["audience_signals"]["themes"][0]["title"] == "alpha theme"
        assert beta["audience_signals"]["themes"][0]["title"] == "beta theme"
    finally:
        with AnalysisSessionLocal() as session:
            for analysis_id, _ in ids:
                session.delete(session.get(AnalysisRecord, analysis_id))
            session.commit()
