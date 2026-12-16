"""Milestone 5 opportunity engine tests (synthetic themes, mocked LLM)."""
import json

import app.services.opportunity_service as opp
from app.services.llm_service import LLMError, MODEL_UNAVAILABLE


def theme(theme_id, emotion, intent, size=5, source="own", intents=None, videos=2):
    return {
        "theme_id": theme_id, "title": f"{emotion} theme", "expressed_emotion": emotion,
        "audience_intent": intent, "underlying_interest": f"{emotion} interest",
        "supporting_comment_ids": [f"{theme_id}-c{i}" for i in range(size)],
        "supporting_comment_count": size, "supporting_video_ids": [f"V{i}" for i in range(videos)],
        "distinct_video_count": videos, "source_type": source, "keywords": ["school"],
        "rule_intent_counts": intents or {intent: size},
        "representative_comments": [{"comment_id": f"{theme_id}-c0", "text": "This reminded me of school"}],
    }


SIGNALS = {"themes": [
    theme("T1", "nostalgia", "shared_memory", size=9, videos=3),
    theme("T2", "excitement", "explicit_content_request", size=4),
    theme("T3", "appreciation", "generic_appreciation", size=20),
    theme("T4", "curiosity", "question", size=6, source="competitor"),
    theme("T5", "appreciation", "specific_appreciation", size=3),
]}
DNA = {
    "inferred": {"primary_niche": "School comedy", "sub_niches": ["school life"],
                 "recurring_topics": [{"topic": "school life"}, {"topic": "exam"}],
                 "content_formats": {"distribution": {"comedy_sketch": 5}}},
    "top_performing_videos": [{"video_id": "V9", "title": "Backbenchers on exam day", "views_vs_median": 2.1}],
}
OWN = [{"title": "Backbenchers on exam day"}, {"title": "Types of students in class"}]
COMPETITORS = [{"channel_name": "Rival", "recent_videos": [{"video_id": "R1", "title": "Every school teacher ever", "view_count": 10}]}]


class FakeLlm:
    def __init__(self, outcome):
        self.outcome = outcome
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return type("R", (), {"content": self.outcome})()


def test_bases_are_assigned_from_evidence_not_from_the_model():
    all_seeds = opp.build_seeds(SIGNALS, DNA, COMPETITORS)
    seeds = {seed["theme_id"]: seed for seed in all_seeds if seed.get("theme_id")}
    assert seeds["T1"]["evidence_basis"] == opp.INFERRED_INTEREST
    assert seeds["T2"]["evidence_basis"] == opp.EXPLICIT_DEMAND
    assert "T3" not in seeds  # generic praise is not evidence for a topic
    assert seeds["T4"]["evidence_basis"] == opp.COMPETITOR
    assert seeds["T5"]["evidence_basis"] == opp.PREFERENCE
    bases = [seed["evidence_basis"] for seed in all_seeds]
    assert opp.CONTINUATION in bases and opp.NICHE in bases


def test_llm_writes_creative_fields_only():
    seeds = opp.build_seeds(SIGNALS, DNA, COMPETITORS)
    ideas = [{"opportunity_id": seed["opportunity_id"], "suggested_title": f"Idea {seed['opportunity_id']}",
              "evidence_basis": opp.EXPLICIT_DEMAND, "supporting_comment_count": 500,
              "opening_hook": "Hook"} for seed in seeds]
    llm = FakeLlm(json.dumps({"ideas": ideas}))
    result, warnings = opp.generate_opportunities(SIGNALS, DNA, OWN, COMPETITORS, llm=llm)
    by_theme = {o["theme_id"]: o for o in result["opportunities"] if o["theme_id"]}
    assert by_theme["T1"]["evidence_basis"] == opp.INFERRED_INTEREST
    assert by_theme["T1"]["supporting_comment_count"] == 9
    assert by_theme["T1"]["supporting_comment_ids"] == [f"T1-c{i}" for i in range(9)]
    assert by_theme["T1"]["suggested_title"].startswith("Idea")
    assert "not an explicit request" in by_theme["T1"]["evidence_limitations"]
    assert result["has_explicit_demand"] is True
    assert "never claim demand" in llm.prompts[0]


def test_ranking_is_deterministic_and_explained():
    result, _ = opp.generate_opportunities(SIGNALS, DNA, OWN, COMPETITORS, use_llm=False)
    ranked = result["opportunities"]
    assert ranked[0]["evidence_basis"] == opp.EXPLICIT_DEMAND
    assert ranked[-1]["evidence_basis"] == opp.NICHE
    assert [o["rank"] for o in ranked] == list(range(1, len(ranked) + 1))
    assert all("basis_priority" in o["ranking_factors"] for o in ranked)
    again, _ = opp.generate_opportunities(SIGNALS, DNA, OWN, COMPETITORS, use_llm=False)
    assert [o["opportunity_id"] for o in again["opportunities"]] == [o["opportunity_id"] for o in ranked]


def test_generic_praise_only_still_produces_labeled_creative_ideas():
    signals = {"themes": [theme("T1", "appreciation", "generic_appreciation", size=30)]}
    result, _ = opp.generate_opportunities(signals, DNA, OWN, COMPETITORS, use_llm=False)
    bases = {o["evidence_basis"] for o in result["opportunities"]}
    assert result["opportunities"]
    assert opp.EXPLICIT_DEMAND not in bases and opp.INFERRED_INTEREST not in bases
    assert bases <= {opp.CONTINUATION, opp.COMPETITOR, opp.NICHE}
    assert result["has_explicit_demand"] is False


def test_competitor_title_copies_are_replaced_and_duplicates_demoted():
    seeds = opp.build_seeds(SIGNALS, DNA, COMPETITORS)
    ideas = [{"opportunity_id": seeds[0]["opportunity_id"], "suggested_title": "Every school teacher ever"},
             {"opportunity_id": seeds[1]["opportunity_id"], "suggested_title": "Types of students in class"}]
    result, warnings = opp.generate_opportunities(SIGNALS, DNA, OWN, COMPETITORS, llm=FakeLlm(json.dumps({"ideas": ideas})))
    titles = [o["suggested_title"] for o in result["opportunities"]]
    assert "Every school teacher ever" not in titles
    assert any("competitor title" in w for w in warnings)
    duplicate = next(o for o in result["opportunities"] if o["suggested_title"] == "Types of students in class")
    assert duplicate["ranking_factors"]["duplicate_penalty"] is True
    assert duplicate["rank"] == len(result["opportunities"])


def test_llm_outage_uses_labeled_templates():
    result, warnings = opp.generate_opportunities(
        SIGNALS, DNA, OWN, COMPETITORS, llm=FakeLlm(LLMError(MODEL_UNAVAILABLE, "gone"))
    )
    assert result["opportunities"]
    assert {o["generated_by"] for o in result["opportunities"]} == {"template"}
    assert "model_unavailable" in warnings[0]


def test_no_signals_no_dna():
    result, _ = opp.generate_opportunities({}, {}, [], [], use_llm=False)
    assert result["opportunities"] == []
