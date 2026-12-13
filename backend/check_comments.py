import json

from app.services.youtube_service import (
    get_channel_details,
    get_recent_videos,
    get_video_comments
)


channel_input = input(
    "Enter YouTube channel URL or handle: "
)

channel = get_channel_details(channel_input)

videos = get_recent_videos(
    channel["uploads_playlist_id"],
    max_videos=1
)

if not videos:

    print("No videos found.")

else:

    video = videos[0]

    print("\nVideo:", video["title"])

    comments = get_video_comments(
        video_id=video["video_id"],
        max_comments=10
    )

    print("\nComments fetched:", len(comments))

    print(
        json.dumps(
            comments,
            indent=4,
            ensure_ascii=False
        )
    )