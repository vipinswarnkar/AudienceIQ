from app.core.config import settings
from app.services.niche_service import detect_niche_with_fallback
from app.services.youtube_service import (
    get_channel_details,
    get_recent_videos
)


def analyze_channel(
    channel_input: str,
    max_videos: int = settings.max_own_videos,
    warning_callback=None,
):

    # Step 1: Fetch channel information
    channel = get_channel_details(channel_input)

    # Step 2: Fetch recent videos
    videos = get_recent_videos(
        uploads_playlist_id=channel["uploads_playlist_id"],
        max_videos=max_videos
    )

    # Step 3: Detect niche using the LLM. If every configured model fails, a
    # labeled keyword profile is used so collected YouTube data is not lost.
    niche, warning = detect_niche_with_fallback(
        channel_name=channel["channel_name"],
        description=channel["description"],
        video_titles=[video["title"] for video in videos],
    )
    if warning and warning_callback:
        warning_callback(warning)

    return {
        "channel": channel,
        "videos": videos,
        "niche_analysis": niche,
    }
