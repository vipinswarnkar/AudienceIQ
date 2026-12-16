"""Measure the rule-based emotion/intent labeler and opportunity grounding.

Usage (from backend/):  python evaluate_audience_signals.py [--json]

1. Labeler accuracy: compares ``label_comment`` with the hand-labeled set in
   tests/evaluation/audience_signals_eval.json. Reports per-label precision,
   recall and F1, macro-F1 over labels that appear in the gold set, and the
   share of comments whose label set matches exactly.
2. Opportunity grounding: builds themes and opportunities from the same
   comments without an AI model and checks that every evidence claim points
   at real comments (no invented counts).

No network or API key is needed.
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

DATASET = Path(__file__).parent / "tests" / "evaluation" / "audience_signals_eval.json"


def load_items() -> list[dict]:
    return json.loads(DATASET.read_text(encoding="utf-8"))["items"]


def predict(item: dict) -> dict:
    from app.services.audience_signal_service import UNKNOWN, label_comment
    from app.services.preprocessing_service import classify_praise

    labels = label_comment(item["text"], classify_praise(item["text"]))
    return {
        "emotions": [e for e in labels["emotions"] if e != UNKNOWN],
        "intents": labels["intents"],
    }


def score(items: list[dict], field: str) -> dict:
    tp: dict[str, int] = defaultdict(int)
    fp: dict[str, int] = defaultdict(int)
    fn: dict[str, int] = defaultdict(int)
    exact = 0
    for item in items:
        gold, pred = set(item[field]), set(item["predicted"][field])
        exact += gold == pred
        for label in gold & pred:
            tp[label] += 1
        for label in pred - gold:
            fp[label] += 1
        for label in gold - pred:
            fn[label] += 1
    per_label = {}
    for label in sorted({label for item in items for label in item[field]}):
        precision = tp[label] / (tp[label] + fp[label]) if tp[label] + fp[label] else 0.0
        recall = tp[label] / (tp[label] + fn[label]) if tp[label] + fn[label] else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        per_label[label] = {
            "support": tp[label] + fn[label],
            "precision": round(precision, 2), "recall": round(recall, 2), "f1": round(f1, 2),
        }
    micro_tp, micro_fp, micro_fn = sum(tp.values()), sum(fp.values()), sum(fn.values())
    micro_p = micro_tp / (micro_tp + micro_fp) if micro_tp + micro_fp else 0.0
    micro_r = micro_tp / (micro_tp + micro_fn) if micro_tp + micro_fn else 0.0
    return {
        "items": len(items),
        "exact_match": round(exact / len(items), 2),
        "macro_f1": round(sum(v["f1"] for v in per_label.values()) / len(per_label), 2),
        "micro_f1": round(2 * micro_p * micro_r / (micro_p + micro_r), 2) if micro_p + micro_r else 0.0,
        "per_label": per_label,
    }


def evaluate_labeler(items: list[dict] | None = None) -> dict:
    items = [dict(item, predicted=predict(item)) for item in (items or load_items())]
    errors = [
        {"id": i["id"], "text": i["text"], "gold": {k: i[k] for k in ("emotions", "intents")}, "predicted": i["predicted"]}
        for i in items
        if set(i["emotions"]) != set(i["predicted"]["emotions"]) or set(i["intents"]) != set(i["predicted"]["intents"])
    ]
    return {"emotions": score(items, "emotions"), "intents": score(items, "intents"), "errors": errors}


def evaluate_grounding(items: list[dict] | None = None) -> dict:
    """Check that opportunities only cite comments that exist and match their basis."""
    from app.services.audience_signal_service import analyze_audience_signals, label_comment
    from app.services.opportunity_service import EXPLICIT_DEMAND, NICHE, generate_opportunities
    from app.services.preprocessing_service import classify_praise

    items = items or load_items()
    comments = [
        {
            "comment_id": item["id"], "original_text": item["text"], "cleaned_text": item["text"].lower(),
            "source_type": "own", "video_id": f"V{index % 5}", "embedding_eligible": True,
            "praise_type": classify_praise(item["text"]),
        }
        for index, item in enumerate(items)
    ]
    by_id = {c["comment_id"]: c for c in comments}
    signals, _ = analyze_audience_signals(comments, "evaluation", use_vector_store=False, use_llm=False)
    dna = {"inferred": {"primary_niche": "School comedy", "recurring_topics": [{"topic": "school life"}]}}
    result, _ = generate_opportunities(signals, dna, [], [], llm=None, use_llm=False)
    checks = {"opportunities": 0, "cited_ids_exist": 0, "count_matches_ids": 0,
              "explicit_has_request_comment": 0, "explicit_total": 0, "niche_without_comment_claims": 0, "niche_total": 0}
    for opp in result["opportunities"]:
        checks["opportunities"] += 1
        ids = opp["supporting_comment_ids"]
        checks["cited_ids_exist"] += all(i in by_id for i in ids)
        checks["count_matches_ids"] += opp["supporting_comment_count"] == len(ids)
        if opp["evidence_basis"] == EXPLICIT_DEMAND:
            checks["explicit_total"] += 1
            checks["explicit_has_request_comment"] += any(
                "explicit_content_request" in label_comment(by_id[i]["original_text"])["intents"] for i in ids
            )
        if opp["evidence_basis"] == NICHE:
            checks["niche_total"] += 1
            checks["niche_without_comment_claims"] += not ids and opp["supporting_comment_count"] == 0
    return {"themes": signals["theme_count"], **checks}


def _table(name: str, result: dict) -> str:
    lines = [f"### {name}", "",
             f"Items: {result['items']} · exact set match: {result['exact_match']:.0%} · "
             f"macro-F1: {result['macro_f1']:.2f} · micro-F1: {result['micro_f1']:.2f}", "",
             "| Label | Support | Precision | Recall | F1 |", "|---|---|---|---|---|"]
    for label, row in result["per_label"].items():
        lines.append(f"| {label} | {row['support']} | {row['precision']:.2f} | {row['recall']:.2f} | {row['f1']:.2f} |")
    return "\n".join(lines)


def main() -> None:
    report = {"labeler": evaluate_labeler(), "grounding": evaluate_grounding()}
    if "--json" in sys.argv:
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return
    print(_table("Emotions", report["labeler"]["emotions"]))
    print()
    print(_table("Intents", report["labeler"]["intents"]))
    print()
    print("### Opportunity grounding")
    for key, value in report["grounding"].items():
        print(f"- {key}: {value}")
    print(f"\n{len(report['labeler']['errors'])} comments had at least one wrong label (run with --json to see them).")


if __name__ == "__main__":
    main()
