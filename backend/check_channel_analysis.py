import json

from app.services.channel_analysis_service import (
    analyze_channel
)


channel_input = input(
    "Enter YouTube channel URL or handle: "
)

result = analyze_channel(channel_input)

print("\nChannel:", result["channel"]["channel_name"])

print("\nVideos analyzed:", len(result["videos"]))

print("\nAI Niche Analysis:\n")

print(
    json.dumps(
        result["niche_analysis"],
        indent=4,
        ensure_ascii=False
    )
)