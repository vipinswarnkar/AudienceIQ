import re
import threading
from urllib.parse import urlparse
from googleapiclient.discovery import build
from app.core.config import settings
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
def get_video_comments(
    video_id: str,
    max_comments: int = settings.max_comments_per_video,
    recent_fraction: float = settings.recent_comment_fraction,
    warning_callback=None,
):

    if max_comments <= 0:
        return []
    if not 0 <= recent_fraction <= 1:
        raise ValueError("recent_fraction must be between 0 and 1")

    youtube = get_youtube_client()

    comments = []
    seen_comment_ids = set()
    recent_limit = min(max_comments, round(max_comments * recent_fraction))
    relevance_limit = max_comments - recent_limit

    for order, order_limit in (
        ("relevance", relevance_limit),
        ("time", max_comments),
    ):
        next_page_token = None
        while len(comments) < (order_limit if order == "relevance" else max_comments):
            remaining = (
                order_limit - len(comments)
                if order == "relevance"
                else max_comments - len(comments)
            )
            if remaining <= 0:
                break

            params = {
                "part": "snippet",
                "videoId": video_id,
                "maxResults": min(remaining, 100),
                "textFormat": "plainText",
                "order": order,
            }
            if next_page_token:
                params["pageToken"] = next_page_token

            try:
                response = youtube.commentThreads().list(**params).execute(
                    num_retries=2
                )
            except HttpError as error:
                try:
                    error_data = json.loads(error.content.decode("utf-8"))
                except (AttributeError, UnicodeDecodeError, json.JSONDecodeError):
                    error_data = {}
                reasons = {
                    item.get("reason")
                    for item in error_data.get("error", {}).get("errors", [])
                }
                if reasons & {"commentsDisabled", "videoNotFound", "videoNotAccessible"}:
                    logger.warning(
                        "Could not collect comments for video %s (%s)",
                        video_id,
                        ", ".join(sorted(reasons)),
                    )
                    if warning_callback:
                        warning_callback(
                            f"Comments unavailable for video {video_id}: "
                            f"{', '.join(sorted(reasons))}."
                        )
                    return comments
                raise

            for item in response.get("items", []):
                top_comment = item["snippet"]["topLevelComment"]
                snippet = top_comment["snippet"]
                comment_id = top_comment["id"]
                if comment_id in seen_comment_ids:
                    continue
                seen_comment_ids.add(comment_id)
                comments.append({
                    "comment_id": comment_id,
                    "video_id": video_id,
                    "text": snippet["textDisplay"],
                    "like_count": snippet.get("likeCount", 0),
                    "reply_count": item["snippet"].get("totalReplyCount", 0),
                    "published_at": snippet["publishedAt"],
                    "updated_at": snippet["updatedAt"],
                })
                if len(comments) >= max_comments:
                    break

            next_page_token = response.get("nextPageToken")
            if not next_page_token:
                break

    return comments[:max_comments]