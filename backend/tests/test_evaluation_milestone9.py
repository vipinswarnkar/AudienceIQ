"""Milestone 9: keep the measured labeler quality from silently regressing.

The floors sit a little under the scores measured when this test was added
(emotions macro-F1 0.83, intents macro-F1 0.76), so a rule change that makes
labels clearly worse fails CI. Raise them when the labeler improves.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import evaluate_audience_signals as evaluation  # noqa: E402


def test_eval_dataset_is_well_formed():
    from app.services.audience_signal_service import EMOTIONS, INTENTS

    items = evaluation.load_items()
    assert len(items) >= 50
    assert len({item["id"] for item in items}) == len(items)
    for item in items:
        assert set(item["emotions"]) <= set(EMOTIONS), item["id"]
        assert item["intents"] and set(item["intents"]) <= set(INTENTS), item["id"]


def test_labeler_quality_floor():
    report = evaluation.evaluate_labeler()
    assert report["emotions"]["macro_f1"] >= 0.78
    assert report["intents"]["macro_f1"] >= 0.70


def test_opportunities_only_cite_real_comments(monkeypatch):
    import app.services.embedding_service as embedding_service

    def no_model(_texts):
        raise RuntimeError("embedding model not loaded in tests")

    monkeypatch.setattr(embedding_service, "embed_texts", no_model)
    grounding = evaluation.evaluate_grounding()
    assert grounding["opportunities"] > 0
    assert grounding["cited_ids_exist"] == grounding["opportunities"]
    assert grounding["count_matches_ids"] == grounding["opportunities"]
    assert grounding["explicit_has_request_comment"] == grounding["explicit_total"]
    assert grounding["niche_without_comment_claims"] == grounding["niche_total"]
