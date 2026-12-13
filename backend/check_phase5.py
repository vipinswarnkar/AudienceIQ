import argparse
import json
import time
from pathlib import Path

from app.services.audience_analysis_service import run_audience_analysis
from app.services.preprocessing_service import (
    export_processed_dataset,
    preprocess_comments,
)


def load_raw_comments(path: Path) -> list[dict]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        if isinstance(payload.get("comments"), list):
            return payload["comments"]
        if isinstance(payload.get("raw_comments"), list):
            return payload["raw_comments"]
        if isinstance(payload.get("processed_comments"), list):
            records = []
            for processed in payload["processed_comments"]:
                record = dict(processed)
                record["text"] = processed.get("original_text", "")
                records.append(record)
            return records
    raise ValueError(
        "JSON must contain a comments/raw_comments list or a Phase 4 result"
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Phase 5 comment preprocessing integration check"
    )
    parser.add_argument(
        "--input",
        type=Path,
        help="Optional local UTF-8 JSON raw comment dataset",
    )
    parser.add_argument(
        "--export",
        action="store_true",
        help="Export processed comments to backend/data/processed_comments.json",
    )
    args = parser.parse_args()

    started_at = time.monotonic()
    warnings: list[str] = []

    if args.input:
        raw_comments = load_raw_comments(args.input)
        result = preprocess_comments(raw_comments)
        print(f"\nLoaded existing raw dataset: {args.input}")
    else:
        channel_input = input("Enter YouTube channel URL or handle: ").strip()
        try:
            raw_analysis = run_audience_analysis(channel_input)
        except Exception as exc:
            print(f"Phase 5 pipeline failed: {exc}")
            raise
        result = preprocess_comments(raw_analysis["comments"])
        warnings.extend(raw_analysis.get("warnings", []))

    statistics = result.statistics
    print("\nPreprocessing statistics")
    print(json.dumps(statistics.model_dump(mode="json"), indent=2, ensure_ascii=False))

    print("\nSource counts")
    print("Own:", statistics.own_comments)
    print("Competitor:", statistics.competitor_comments)
    print("Languages:", statistics.language_distribution)
    print("Scripts:", statistics.script_distribution)
    print("Suspected spam:", statistics.suspected_spam_comments)
    print("Noise:", statistics.noise_comments)
    print("Duplicate comment IDs removed:", statistics.duplicate_comment_ids_removed)
    print("Duplicate text groups:", statistics.duplicate_text_groups)

    print("\nBefore-and-after examples")
    for processed in result.processed_comments[:5]:
        print("- Original:", repr(processed.original_text))
        print("  Cleaned:", repr(processed.cleaned_text))
        print("  Flags:", processed.quality_flags)

    if args.export:
        output_path = export_processed_dataset(result)
        print(f"\nExported UTF-8 dataset: {output_path}")

    elapsed = time.monotonic() - started_at
    print(f"\nExecution time: {elapsed:.2f} seconds")
    print("Warnings:")
    for warning in warnings + statistics.warnings:
        print("-", warning)


if __name__ == "__main__":
    main()
