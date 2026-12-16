import re
import threading
from urllib.parse import urlparse
from googleapiclient.discovery import build
from app.core.config import settings
from app.database.cache_database import get_cached, make_cache_key, set_cached
import json
import logging
from googleapiclient.errors import HttpError

logger = logging.getLogger(__name__)

_client_cache = threading.local()


def get_youtube_client():
    """Return a YouTube client reused within the current thread.

    Building a client parses the discovery document, so it is cached instead
    of rebuilt for every request. The underlying httplib2 transport is not
    thread-safe, so each worker thread keeps its own client.
    """
    client = getattr(_client_cache, "client", None)
    key = settings.youtube_api_key
    if client is None or getattr(_client_cache, "key", None) != key:
        client = build(
            "youtube",
            "v3",
            developerKey=key,
            cache_discovery=False,
        )
        _client_cache.client = client
        _client_cache.key = key
    return client

def get_channel_details(channel_input: str):

    identifier = extract_channel_identifier(
        channel_input
    )

    youtube = get_youtube_client()

    params = {
        "part": "snippet,statistics,contentDetails"
    }

    if identifier["type"] == "handle":
        params["forHandle"] = identifier["value"]

    else:
        params["id"] = identifier["value"]

    response = youtube.channels().list(
        **params
    ).execute()

    items = response.get("items", [])

    if not items:
        raise ValueError("YouTube channel not found")

    channel = items[0]

    snippet = channel["snippet"]
    statistics = channel["statistics"]

    return {
        "channel_id": channel["id"],
        "channel_name": snippet["title"],
        "description": snippet.get("description", ""),
        "subscriber_count": int(
            statistics["subscriberCount"]
        ) if "subscriberCount" in statistics else None,
        "view_count": int(
            statistics.get("viewCount", 0)
        ),
        "video_count": int(
            statistics.get("videoCount", 0)
        ),
        "thumbnail": snippet.get(
            "thumbnails", {}
        ).get("high", {}).get("url"),
        "uploads_playlist_id": channel[
            "contentDetails"
        ]["relatedPlaylists"]["uploads"]
    }

def extract_channel_identifier(channel_input: str):

    channel_input = channel_input.strip()

    # Direct YouTube handle
    if channel_input.startswith("@"):
        return {
            "type": "handle",
            "value": channel_input.lstrip("@").strip()
        }

    # Direct YouTube channel ID
    if re.fullmatch(r"UC[A-Za-z0-9_-]{22}", channel_input):
        return {
            "type": "id",
            "value": channel_input
        }

    # Add protocol if missing
    if not channel_input.startswith(("http://", "https://")):
        channel_input = "https://" + channel_input

    parsed_url = urlparse(channel_input)

    # Validate domain
    if parsed_url.hostname not in (
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com"
    ):
        raise ValueError("Invalid YouTube URL")

    path_parts = parsed_url.path.strip("/").split("/")

    # Handle-based URL
    if path_parts[0].startswith("@"):
        return {
            "type": "handle",
            "value": path_parts[0].lstrip("@").strip()
        }

    # Channel ID-based URL
    if (
        len(path_parts) >= 2
        and path_parts[0] == "channel"
        and re.fullmatch(r"UC[A-Za-z0-9_-]{22}", path_parts[1])
    ):
        return {
            "type": "id",
            "value": path_parts[1]
        }

    raise ValueError("Unsupported YouTube channel format")

def get_recent_videos(
    uploads_playlist_id: str,
    max_videos: int = 5
):

    youtube = get_youtube_client()

    playlist_response = youtube.playlistItems().list(
        part="contentDetails",
        playlistId=uploads_playlist_id,
        maxResults=min(max_videos, 50)
    ).execute()

    video_ids = [
        item["contentDetails"]["videoId"]
        for item in playlist_response.get("items", [])
    ]

    if not video_ids:
        return []

    video_response = youtube.videos().list(
        part="snippet,statistics,contentDetails",
        id=",".join(video_ids)
    ).execute()

    videos = []

    for video in video_response.get("items", []):

        snippet = video["snippet"]
        statistics = video.get("statistics", {})

        videos.append({
            "video_id": video["id"],
            "title": snippet["title"],
            "description": snippet.get("description", ""),
            "published_at": snippet["publishedAt"],
            "view_count": int(
                statistics.get("viewCount", 0)
            ),
            "like_count": int(
                statistics["likeCount"]
            ) if "likeCount" in statistics else None,
            "comment_count": int(
                statistics["commentCount"]
            ) if "commentCount" in statistics else None,
            "duration": video["contentDetails"]["duration"],
            "url": f"https://www.youtube.com/watch?v={video['id']}"
        })

    return videos
UNAVAILABLE_REASONS = {"commentsDisabled", "videoNotFound", "videoNotAccessible"}


def _comment_page(youtube, params: dict) -> dict:
    """Fetch one commentThreads page, reusing a cached copy when fresh."""
    cache_key = make_cache_key("commentThreads.list", params)
    cached = get_cached(cache_key)
    if cached is not None:
        cached["_from_cache"] = True
        return cached
    response = youtube.commentThreads().list(**params).execute(num_retries=2)
    set_cached(cache_key, response)
    return response


def _comment_record(item: dict, video_id: str, strategy: str) -> tuple[str, dict]:
    top_comment = item["snippet"]["topLevelComment"]
    snippet = top_comment["snippet"]
    return top_comment["id"], {
        "comment_id": top_comment["id"],
        "video_id": video_id,
        "text": snippet["textDisplay"],
        "like_count": snippet.get("likeCount", 0),
        "reply_count": item["snippet"].get("totalReplyCount", 0),
        "published_at": snippet["publishedAt"],
        "updated_at": snippet["updatedAt"],
        "sampling_strategy": strategy,
    }


def get_video_comments_with_report(
    video_id: str,
    max_comments: int = settings.max_comments_per_video,
    recent_fraction: float = settings.recent_comment_fraction,
    warning_callback=None,
    max_pages: int | None = None,
) -> tuple[list[dict], dict]:
    """Sample a mix of relevance-ordered and recent comments for one video.

    Passes, all sharing one page budget (each page costs 1 quota unit):

    1. ``relevance`` until its share of the target is reached;
    2. ``time`` (newest first) until the total target is reached;
    3. ``relevance`` again if recent comments were exhausted or were mostly
       duplicates, so overlap between the two orders does not shrink the
       sample.

    Returns ``(comments, report)``; the report records what was requested,
    collected per strategy, duplicates skipped, pages used and why
    collection stopped.
    """
    report: dict = {
        "video_id": video_id,
        "requested": max(0, max_comments),
        "collected": 0,
        "by_strategy": {"relevance": 0, "time": 0},
        "duplicates_skipped": 0,
        "pages_fetched": 0,
        "cached_pages": 0,
        "status": "ok",
        "stop_reason": "limit_reached",
    }
    if max_comments <= 0:
        report["stop_reason"] = "no_comments_requested"
        return [], report
    if not 0 <= recent_fraction <= 1:
        raise ValueError("recent_fraction must be between 0 and 1")

    page_budget = max(1, max_pages or settings.max_comment_pages_per_video)
    youtube = get_youtube_client()
    comments: list[dict] = []
    seen_comment_ids: set[str] = set()
    recent_target = min(max_comments, round(max_comments * recent_fraction))
    relevance_target = max_comments - recent_target
    next_tokens: dict[str, str | None] = {}
    exhausted: set[str] = set()

    def run_pass(order: str, target_total: int) -> bool:
        """Fetch pages of ``order`` until ``target_total`` comments are
        collected. Returns False when collection must stop entirely."""
        while len(comments) < target_total and order not in exhausted:
            if report["pages_fetched"] >= page_budget:
                report["stop_reason"] = "page_budget_reached"
                return False
            params = {
                "part": "snippet",
                "videoId": video_id,
                # Quota is charged per request, not per item, so always ask
                # for a full page; extra items are simply not used.
                "maxResults": 100,
                "textFormat": "plainText",
                "order": order,
            }
            if next_tokens.get(order):
                params["pageToken"] = next_tokens[order]
            try:
                response = _comment_page(youtube, params)
            except HttpError as error:
                try:
                    error_data = json.loads(error.content.decode("utf-8"))
                except (AttributeError, UnicodeDecodeError, json.JSONDecodeError):
                    error_data = {}
                reasons = {
                    item.get("reason")
                    for item in error_data.get("error", {}).get("errors", [])
                }
                if reasons & UNAVAILABLE_REASONS:
                    logger.warning(
                        "Could not collect comments for video %s (%s)",
                        video_id,
                        ", ".join(sorted(reasons)),
                    )
                    report["status"] = (
                        "comments_disabled" if "commentsDisabled" in reasons else "unavailable"
                    )
                    report["stop_reason"] = report["status"]
                    if warning_callback:
                        warning_callback(
                            f"Comments unavailable for video {video_id}: "
                            f"{', '.join(sorted(reasons))}."
                        )
                    return False
                raise
            report["pages_fetched"] += 1
            if response.get("_from_cache"):
                report["cached_pages"] += 1

            for item in response.get("items", []):
                if len(comments) >= target_total:
                    break
                comment_id, record = _comment_record(item, video_id, order)
                if comment_id in seen_comment_ids:
                    report["duplicates_skipped"] += 1
                    continue
                seen_comment_ids.add(comment_id)
                comments.append(record)
                report["by_strategy"][order] += 1

            next_tokens[order] = response.get("nextPageToken")
            if not next_tokens[order]:
                exhausted.add(order)
        return True

    if (
        run_pass("relevance", relevance_target)
        and run_pass("time", max_comments)
        and run_pass("relevance", max_comments)
    ):
        if len(comments) < max_comments:
            report["stop_reason"] = "all_available_comments_collected"

    report["collected"] = len(comments)
    return comments, report


def get_video_comments(
    video_id: str,
    max_comments: int = settings.max_comments_per_video,
    recent_fraction: float = settings.recent_comment_fraction,
    warning_callback=None,
):
    comments, _report = get_video_comments_with_report(
        video_id,
        max_comments=max_comments,
        recent_fraction=recent_fraction,
        warning_callback=warning_callback,
    )
    return comments
