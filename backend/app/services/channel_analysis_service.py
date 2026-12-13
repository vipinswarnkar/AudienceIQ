from app.services.youtube_service import (
    get_channel_details,
    get_recent_videos
)

from app.services.niche_service import detect_niche
from app.core.config import settings


def analyze_channel(
    channel_input: str,
    max_videos: int = settings.max_own_videos
):

    # Step 1: Fetch channel information
    channel = get_channel_details(channel_input)

    # Step 2: Fetch recent videos
    videos = get_recent_videos(
        uploads_playlist_id=channel["uploads_playlist_id"],
        max_videos=max_videos
    )

    # Step 3: Extract video titles
    video_titles = [
        video["title"]
        for video in videos
    ]

    # Step 4: Detect niche using LLM
    niche = detect_niche(
        channel_name=channel["channel_name"],
        description=channel["description"],
        video_titles=video_titles
    )

    # Step 5: Combine all results
    return {
        "channel": channel,
        "videos": videos,
        "niche_analysis": niche.model_dump()
    }