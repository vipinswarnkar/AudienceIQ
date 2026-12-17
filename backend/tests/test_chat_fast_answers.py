"""Chat questions answered from the stored analysis, without retrieval or the AI model."""
from fastapi.testclient import TestClient

import app.services.rag_service as rag
from app.main import app
from app.services.llm_service import LLMError, MODEL_UNAVAILABLE


def theme(theme_id, emotion, intent, source="own", size=5):
    return {
        "theme_id": theme_id, "title": f"{emotion} theme", "expressed_emotion": emotion,
        "audience_intent": intent, "underlying_interest": f"{emotion} interest", "keywords": ["school"],
        "supporting_comment_count": size, "distinct_video_count": 2, "source_type": source,
        "representative_comments": [{"comment_id": f"{theme_id}-c", "text": f"{emotion} comment", "source_type": source}],
    }


ANALYSIS = {
    "audience_signals": {
        "themes": [theme("T1", "nostalgia", "shared_memory", size=9), theme("T2", "curiosity", "question"),
                   theme("T3", "amusement", "general_reaction", source="competitor")],
        "distributions": {"all": {"emotions": {"denominator": 40, "counts": {"nostalgia": 12, "curiosity": 8, "unknown": 5}}}},
    },
    "opportunities": {"opportunities": [
        {"opportunity_id": "O1", "suggested_title": "School memories", "evidence_basis": "inferred_audience_interest",
         "evidence_basis_label": "Inferred audience interest", "is_observed_demand": True, "theme_id": "T1",
         "audience_signal": "Shared memories", "supporting_comment_count": 9},
    ]},
}


def test_emotion_overview_uses_stored_counts_and_cites_comments():
    result = rag.stored_intelligence_answer("What emotions do my viewers express most?", ANALYSIS)
    assert "nostalgia: 12 of 40" in result["answer"]
    assert "unknown" not in result["answer"]
    assert result["citations"] and result["citations"][0]["comment_id"] == "T1-c"


def test_explicit_request_question_says_when_there_are_none():
    result = rag.stored_intelligence_answer("Which ideas are backed by explicit audience requests?", ANALYSIS)
    assert "No idea in this analysis is backed by an explicit request" in result["answer"]
    assert "O1" in result["answer"]


def test_competitor_gap_lists_competitor_only_themes():
    result = rag.stored_intelligence_answer("What do competitor audiences care about that mine does not?", ANALYSIS)
    assert "amusement theme" in result["answer"]
    assert "nostalgia theme" not in result["answer"]


def test_interest_question_and_idea_requests():
    assert "nostalgia interest" in rag.stored_intelligence_answer("What is my audience really interested in?", ANALYSIS)["answer"]
    # Idea requests still go to the recommendation engine.
    assert rag.stored_intelligence_answer("Turn the strongest audience feeling into a video idea.", ANALYSIS) is None
    assert rag.stored_intelligence_answer("What should I create next?", ANALYSIS) is None


def test_insight_answer_falls_back_to_themes_when_model_fails(monkeypatch):
    monkeypatch.setattr(rag, "load_analysis_context", lambda _dataset: ANALYSIS)
    monkeypatch.setattr(rag, "ensure_existing_videos_indexed", lambda *a, **k: None)
    monkeypatch.setattr(rag, "retrieve_evidence", lambda *a, **k: {"results": [], "warnings": []})
    monkeypatch.setattr(rag, "add_evidence_ids", lambda _r: [])

    def fail(*_args, **_kwargs):
        raise LLMError(MODEL_UNAVAILABLE, "down")

    monkeypatch.setattr(rag, "generate_answer", fail)
    result = rag.run_rag("Why do my viewers feel nostalgic about these videos?", "dataset")
    assert result["status"] == "degraded"
    assert "largest themes" in result["answer"]
    assert any("AI model failed" in w for w in result["warnings"])


def test_settings_endpoint_returns_presets_without_secrets():
    data = TestClient(app).get("/api/settings").json()
    assert data["presets"]["standard"]["max_videos"] == 10
    assert data["maximums"]["max_comments_per_video"] == 100
    assert "key" not in str(data).casefold()


def test_model_answers_with_stored_facts_and_own_suggestions(monkeypatch):
    monkeypatch.setattr(rag, "load_analysis_context", lambda _dataset: ANALYSIS)
    monkeypatch.setattr(rag, "ensure_existing_videos_indexed", lambda *a, **k: None)
    monkeypatch.setattr(rag, "retrieve_evidence", lambda *a, **k: {"results": [], "warnings": []})
    monkeypatch.setattr(rag, "add_evidence_ids", lambda _r: [])
    prompts = []

    class Llm:
        def invoke(self, prompt):
            prompts.append(prompt)
            return type("R", (), {"content": "**What your audience says** Nostalgia leads [C1].\n**My suggestions** Try a school reunion sketch."})()

    result = rag.run_rag("What emotions do my viewers express most?", "dataset", llm=Llm())
    assert "nostalgia: 12 of 40" in prompts[0]  # exact counts given to the model
    assert "My suggestions" in prompts[0]  # model is asked for its own ideas too
    assert "school reunion" in result["answer"]
    assert result["citations"] and result["status"] == "completed"
