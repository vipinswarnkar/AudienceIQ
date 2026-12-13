import json

from app.services.youtube_service import (
    get_channel_details,
    get_recent_videos
)


channel_input = input(
    "Enter YouTube channel URL or handle: "
)

channel = get_channel_details(channel_input)

videos = get_recent_videos(
    uploads_playlist_id=channel["uploads_playlist_id"],
    max_videos=5
)

print("\nChannel:", channel["channel_name"])

print("\nTotal videos fetched:", len(videos))

print(json.dumps(videos, indent=4))