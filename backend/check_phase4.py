import json
import time

from app.services.audience_analysis_service import run_audience_analysis


channel_input = input("Enter YouTube channel URL or handle: ").strip()
started_at = time.monotonic()

try:
    result = run_audience_analysis(channel_input)
except Exception as exc:
    print(f"Phase 4 failed: {exc}")
    raise

elapsed = time.monotonic() - started_at
niche = result["niche_analysis"]

print("\nDetected niche:", niche.get("primary_niche", "Unknown"))
print("Search keywords:", ", ".join(niche.get("search_keywords", []) or []))
print("Candidate competitors:", result["statistics"]["competitor_candidates_discovered"])
print("\nSelected competitors:")
for competitor in result["competitors"]:
    print(
        f"- {competitor['channel_name']} | "
        f"similarity={competitor['similarity_score']:.4f} | "
        f"rank={competitor['rank']} | "
        f"videos={len(competitor.get('recent_videos', []))}"
    )

print("\nVideos analyzed:")
print("Own:", result["statistics"]["own_videos_analyzed"])
print("Competitor:", result["statistics"]["competitor_videos_analyzed"])
print("Own comments:", result["statistics"]["own_comments"])
print("Competitor comments:", result["statistics"]["competitor_comments"])
print("Total comments:", result["statistics"]["total_comments"])

print("\nSample enriched comments:")
for comment in result["comments"][:3]:
    print(json.dumps(comment, indent=2, ensure_ascii=False))

print(f"\nExecution time: {elapsed:.2f} seconds")
print("Warnings:")
for warning in result["warnings"]:
    print("-", warning)
