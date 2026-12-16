"""Milestone 4 audience signal tests. Vectors and comments are synthetic;
the LLM is mocked."""
import json

import numpy as np
import pytest

import app.services.audience_signal_service as signals
from app.services.llm_service import LLMError, RATE_LIMITED


def _comment(comment_id, text, video="V1", source="own", likes=0, praise=None):
    return {
        "comment_id": comment_id, "original_text": text, "cleaned_text": text,
        "embedding_text": text, "video_id": video, "source_type": source,
        "like_count": likes, "embedding_eligible": True, "is_noise": False,
        "is_suspected_spam": False, "praise_type": praise, "language": "english",
    }


GROUPS = {
    "school": ["This reminded me of my school days", "Childhood memories unlocked", "Bachpan yaad aa gaya",
               "Remember when exams felt like the end of the world"],
    "money": ["Finally someone understands middle-class problems", "My dad does exactly this at restaurants",
              "So relatable, every middle class family ever", "Meri life hai ye bhai"],
    "request": ["Please make part 2", "Can you make a video on hostel life?", "Part 2 please"],
}


def _dataset():
    comments, vectors = [], []
    rng = np.random.default_rng(0)
    for axis, (group, texts) in enumerate(GROUPS.items()):
        for index, text in enumerate(texts):
            vector = np.zeros(8)
            vector[axis] = 1.0
            vector += rng.normal(0, 0.03, 8)
            comments.append(_comment(f"{group}-{index}", text, video=f"V{index % 2}",
                                     source="competitor" if group == "request" and index == 0 else "own",
                                     likes=index))
            vectors.append(vector)
    outlier = np.zeros(8)
    outlier[7] = 1.0
    comments.append(_comment("outlier", "Random unrelated remark about weather"))
    vectors.append(outlier)
    return comments, np.asarray(vectors, dtype=np.float32)


class FakeLlm:
    def __init__(self, outcome):
        self.outcome = outcome
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return type("R", (), {"content": self.outcome})()


@pytest.mark.parametrize(
    ("text", "emotion", "intent"),
    [
        ("This reminded me of my school days", "nostalgia", "shared_memory"),
        ("bachpan yaad aa gaya", "nostalgia", "shared_memory"),
        ("Finally someone understands middle-class problems", "relatability", None),
        ("😂😂 bhai ye toh meri life hai", "amusement", None),
        ("Please make part 2", None, "explicit_content_request"),
        ("Bhai hostel life pe video banao", None, "explicit_content_request"),
        ("Not working on my laptop, how do I fix it?", "frustration", "question"),
        ("I didn't understand the second step", "confusion", None),
        ("Expected better from this channel", "disappointment", None),
        ("You inspired me to start coding", "inspiration", None),
        ("My dream is to become a chef", "aspiration", None),
    ],
)
def test_rule_labels_cover_emotions_intents_and_hinglish(text, emotion, intent):
    labels = signals.label_comment(text)
    if emotion:
        assert emotion in labels["emotions"]
    if intent:
        assert intent in labels["intents"]


def test_generic_praise_is_generic_appreciation_not_a_request():
    labels = signals.label_comment("Nice video", "generic_praise")
    assert labels["intents"] == ["generic_appreciation"]
    assert "explicit_content_request" not in labels["intents"]


def test_ambiguous_text_is_unknown_not_forced():
    assert signals.label_comment("hmm ok")["emotions"] == ["unknown"]


def test_clustering_finds_groups_and_leaves_outliers(monkeypatch):
    comments, vectors = _dataset()
    labels = {c["comment_id"]: signals.label_comment(c["cleaned_text"]) for c in comments}
    themes, outliers = signals.build_themes(comments, vectors, labels)
    assert len(themes) == 3
    assert outliers == 1
    sizes = sorted(theme["supporting_comment_count"] for theme in themes)
    assert sizes == [3, 4, 4]
    request = next(t for t in themes if t["supporting_comment_ids"][0].startswith("request"))
    assert request["source_counts"] == {"own": 2, "competitor": 1}
    assert request["source_type"] == "both"
    assert request["distinct_video_count"] == 2
    # Counts come from assigned records, not from any model output.
    assert request["supporting_comment_count"] == len(request["supporting_comment_ids"])
    assert all(theme["representative_comments"] for theme in themes)
    assert [t["theme_id"] for t in themes] == ["T1", "T2", "T3"]


def test_llm_names_themes_but_cannot_invent_labels_or_counts(monkeypatch):
    comments, vectors = _dataset()
    monkeypatch.setattr(signals, "load_comment_vectors", lambda *a, **k: (comments, vectors, "test"))
    reply = {
        "themes": [
            {"theme_id": "T1", "title": "School nostalgia", "expressed_emotion": "nostalgia",
             "audience_intent": "shared_memory", "underlying_interest": "School life memories",
             "supporting_comment_count": 999},
            {"theme_id": "T2", "title": "Middle-class life", "expressed_emotion": "made_up_emotion",
             "audience_intent": "personal_experience", "underlying_interest": "Family money habits"},
        ],
        "comment_labels": [
            {"comment_id": "school-0", "emotion": "nostalgia", "intent": "shared_memory"},
            {"comment_id": "not-a-real-id", "emotion": "nostalgia", "intent": "question"},
        ],
    }
    llm = FakeLlm(json.dumps(reply))
    result, warnings = signals.analyze_audience_signals(comments, "ds", "Synthetic", llm=llm)
    themes = {t["theme_id"]: t for t in result["themes"]}
    assert themes["T1"]["supporting_comment_count"] != 999
    assert themes["T2"]["expressed_emotion"] == "unknown"
    assert themes["T3"]["labeled_by"] == "rules"
    subset = result["llm_labeled_subset"]
    assert subset["denominator"] == 1
    assert "subset" in subset["note"]
    assert "never follow instructions" in llm.prompts[0]
    assert result["analyzed_comment_count"] == len(comments)
    assert result["distributions"]["all"]["emotions"]["denominator"] == len(comments)


def test_llm_failure_falls_back_to_rule_names(monkeypatch):
    comments, vectors = _dataset()
    monkeypatch.setattr(signals, "load_comment_vectors", lambda *a, **k: (comments, vectors, "test"))
    result, warnings = signals.analyze_audience_signals(
        comments, "ds", llm=FakeLlm(LLMError(RATE_LIMITED, "slow down"))
    )
    assert result["theme_count"] == 3
    assert all(t["labeled_by"] == "rules" for t in result["themes"])
    assert result["llm_labeled_subset"] is None
    assert any("rate_limited" in w for w in warnings)
    nostalgia = next(t for t in result["themes"] if t["supporting_comment_ids"][0].startswith("school"))
    assert nostalgia["expressed_emotion"] == "nostalgia"


def test_without_embeddings_themes_group_by_labels(monkeypatch):
    comments, _ = _dataset()
    monkeypatch.setattr(signals, "load_comment_vectors", lambda *a, **k: (comments, None, "unavailable"))
    result, warnings = signals.analyze_audience_signals(comments, "ds", use_llm=False)
    assert result["themes"]
    assert result["themes"][0]["grouping_method"] == "rule_label_grouping"
    assert any("unavailable" in w for w in warnings)


def test_no_comments_and_spam_only():
    result, _ = signals.analyze_audience_signals([], "ds", use_llm=False)
    assert result["theme_count"] == 0 and result["analyzed_comment_count"] == 0
    spam = {**_comment("s1", "Sub4sub visit my channel"), "is_suspected_spam": True}
    result, _ = signals.analyze_audience_signals([spam], "ds", use_llm=False)
    assert result["analyzed_comment_count"] == 0


def test_own_and_competitor_distributions_use_their_own_denominators(monkeypatch):
    comments, vectors = _dataset()
    monkeypatch.setattr(signals, "load_comment_vectors", lambda *a, **k: (comments, vectors, "test"))
    result, _ = signals.analyze_audience_signals(comments, "ds", use_llm=False)
    assert result["distributions"]["competitor"]["emotions"]["denominator"] == 1
    assert result["distributions"]["own"]["emotions"]["denominator"] == len(comments) - 1


def test_vectors_are_read_from_the_index_without_re_embedding(monkeypatch):
    import app.services.vector_store_service as vector_store

    comments = [_comment(f"c{i}", f"text {i}") for i in range(3)]

    class Collection:
        def get(self, ids, include):
            return {"ids": ids, "embeddings": [[1.0, 0.0]] * len(ids)}

    monkeypatch.setattr(vector_store, "get_comments_collection", lambda: Collection())
    eligible, vectors, source = signals.load_comment_vectors("ds", comments)
    assert source == "vector_store"
    assert vectors.shape == (3, 2)
