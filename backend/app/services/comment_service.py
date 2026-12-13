from app.services.youtube_service import get_video_comments
from app.core.config import settings
import logging

logger = logging.getLogger(__name__)


def collect_channel_comments(
    channel: dict,
    videos: list[dict],
    source_type: str = "own",
    max_comments_per_video: int = settings.max_comments_per_video
):

    if source_type not in ("own", "competitor"):
        raise ValueError("Invalid source type")

    all_comments = []
    seen_comment_ids = set()

    for video in videos:
        logger.debug("Fetching comments for video %s", video.get("video_id"))

        comments = get_video_comments(
            video_id=video["video_id"],
            max_comments=max_comments_per_video
        )

        for comment in comments:

            comment_id = comment["comment_id"]

            if comment_id in seen_comment_ids:
                continue

            seen_comment_ids.add(comment_id)

            enriched_comment = {
                **comment,
                "channel_id": channel["channel_id"],
                "channel_name": channel["channel_name"],
                "video_title": video["title"],
                "video_url": video["url"],
                "source_type": source_type
            }

            all_comments.append(enriched_comment)

    return all_comments