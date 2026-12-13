import json

from app.services.youtube_service import (
    get_channel_details,
    get_recent_videos
)

from app.services.comment_service import (
    collect_channel_comments
)


channel_input = input(
    "Enter YouTube channel URL or handle: "
)

channel = get_channel_details(channel_input)

videos = get_recent_videos(
    channel["uploads_playlist_id"],
    max_videos=3
)

comments = collect_channel_comments(
    channel=channel,
    videos=videos,
    source_type="own",
    max_comments_per_video=10
)

print("\nChannel:", channel["channel_name"])
print("Videos analyzed:", len(videos))
print("Total unique comments:", len(comments))

print("\nSample comments:")

print(
    json.dumps(
        comments[:2],
        indent=4,
        ensure_ascii=False
    )
)