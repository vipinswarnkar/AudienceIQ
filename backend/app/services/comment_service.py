from app.services.youtube_service import get_video_comments
from app.core.config import settings
import logging
import json
from concurrent.futures import ThreadPoolExecutor, as_completed

from googleapiclient.errors import HttpError

logger = logging.getLogger(__name__)


def _http_error_reasons(error: HttpError) -> set[str]:
    try:
        payload = json.loads(error.content.decode("utf-8"))
    except (AttributeError, UnicodeDecodeError, json.JSONDecodeError):
        return set()
    return {
        item.get("reason")
        for item in payload.get("error", {}).get("errors", [])
        if item.get("reason")
    }


QUOTA_REASONS = {"dailyLimitExceeded", "quotaExceeded", "userRateLimitExceeded"}


def _fetch_video_comments(video, max_comments_per_video, warning_callback):
    """Fetch one video's comments; returns ``None`` when it failed softly."""
    logger.debug("Fetching comments for video %s", video.get("video_id"))
    try:
        return get_video_comments(
            video_id=video["video_id"],
            max_comments=max_comments_per_video,
            warning_callback=warning_callback,
        )
    except HttpError as error:
        reasons = _http_error_reasons(error)
        if reasons & QUOTA_REASONS:
            raise
        message = (
            f"Comment collection failed for video {video.get('video_id')}; "
            "other videos will continue."
        )
        logger.warning("%s API reasons: %s", message, sorted(reasons))
        if warning_callback:
            warning_callback(message)
        return None


def collect_channel_comments(
    channel: dict,
    videos: list[dict],
    source_type: str = "own",
    max_comments_per_video: int = settings.max_comments_per_video,
    warning_callback=None,
    progress_callback=None,
    max_workers: int | None = None,
):
    """Collect comments for several videos with bounded concurrency.

    Videos are fetched in parallel (``YOUTUBE_MAX_WORKERS`` at a time) but
    results are merged in the original video order, so output is
    deterministic. A quota error stops the whole collection.
    """

    if source_type not in ("own", "competitor"):
        raise ValueError("Invalid source type")

    workers = max(1, min(max_workers or settings.youtube_max_workers, len(videos) or 1))
    results: list[list[dict] | None] = [None] * len(videos)
    completed = 0

    if workers == 1:
        for index, video in enumerate(videos):
            results[index] = _fetch_video_comments(
                video, max_comments_per_video, warning_callback
            )
            completed += 1
            if progress_callback:
                progress_callback(completed, len(videos))
    else:
        with ThreadPoolExecutor(
            max_workers=workers, thread_name_prefix="yt-comments"
        ) as executor:
            futures = {
                executor.submit(
                    _fetch_video_comments,
                    video,
                    max_comments_per_video,
                    warning_callback,
                ): index
                for index, video in enumerate(videos)
            }
            try:
                for future in as_completed(futures):
                    results[futures[future]] = future.result()
                    completed += 1
                    if progress_callback:
                        progress_callback(completed, len(videos))
            except BaseException:
                for future in futures:
                    future.cancel()
                raise

    all_comments = []
    seen_comment_ids = set()
    for video, comments in zip(videos, results):
        for comment in comments or []:
            comment_id = comment["comment_id"]
            if comment_id in seen_comment_ids:
                continue
            seen_comment_ids.add(comment_id)
            all_comments.append({
                **comment,
                "channel_id": channel["channel_id"],
                "channel_name": channel["channel_name"],
                "video_title": video["title"],
                "video_url": video["url"],
                "source_type": source_type,
            })

    return all_comments
