import json
import time

from app.services.audience_analysis_service import run_audience_analysis


channel_input = input("Enter YouTube channel URL or handle: ").strip()
started_at = time.monotonic()

try:
    result = run_audience_analysis(channel_input)
except Exception as exc:
    print(f"Complete audience pipeline failed: {exc}")
    raise

elapsed = time.monotonic() - started_at

print(
    json.dumps(
        {
            "channel": result["channel"],
            "niche_analysis": result["niche_analysis"],
            "competitors_selected": len(result["competitors"]),
            "collection_statistics": result["statistics"],
            "preprocessing_statistics": result["preprocessing_statistics"],
            "indexing_statistics": result["indexing_statistics"],
            "dataset_id": result["dataset_id"],
            "warnings": result["warnings"],
            "status": result["status"],
        },
        indent=2,
        ensure_ascii=False,
    )
)
print(f"\nExecution time: {elapsed:.2f} seconds")
