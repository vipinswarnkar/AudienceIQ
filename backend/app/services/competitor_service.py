import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Iterable

import numpy as np
from googleapiclient.errors import HttpError

from app.core.config import settings
from app.services.embedding_service import embed_text, embed_texts
from app.services.youtube_service import get_recent_videos, get_youtube_client
from app.services.comment_service import collect_channel_comments

logger = logging.getLogger(__name__)


class YouTubeApiError(RuntimeError):
    pass


def _http_error_reasons(error: HttpError) -> list[str]:
    try:
        data = json.loads(error.content.decode("utf-8"))
    except (AttributeError, json.JSONDecodeError):
        return []
    return [
        item.get("reason")
        for item in data.get("error", {}).get("errors", [])
        if item.get("reason")
    ]


def _execute_with_retries(request, operation: str):
    transient_statuses = {500, 502, 503, 504}
    transient_reasons = {"backendError", "internalError", "rateLimitExceeded"}

    for attempt in range(3):
        try:
            return request.execute()
        except HttpError as error:
            status = getattr(error.resp, "status", None)
            reasons = _http_error_reasons(error)
            if status in transient_statuses or set(reasons) & transient_reasons:
                if attempt < 2:
                    time.sleep(0.25 * (attempt + 1))
                    continue
                raise YouTubeApiError(
                    f"YouTube temporary failure while {operation}; retries exhausted"
                ) from error

            if status in (401, 403) or set(reasons) & {
                "dailyLimitExceeded",
                "quotaExceeded",
                "userRateLimitExceeded",
            }:
                raise YouTubeApiError(
                    f"YouTube authentication or quota failure while {operation}"
                ) from error
            raise YouTubeApiError(
                f"YouTube API failure while {operation}: {error}"
            ) from error


def discover_competitor_candidates(
    search_keywords: list[str],
    own_channel_id: str,
    max_keywords: int = 3,
    results_per_keyword: int = 5,
) -> list[dict]:
    distinct_keywords: list[str] = []
    for keyword in search_keywords:
        if not keyword or not keyword.strip():
            continue
        clean_keyword = keyword.strip()
        if clean_keyword not in distinct_keywords:
            distinct_keywords.append(clean_keyword)
        if len(distinct_keywords) >= max_keywords:
            break

    if not distinct_keywords:
        return []

    youtube = get_youtube_client()
    candidates: dict[str, dict] = {}

    for keyword in distinct_keywords:
        request = youtube.search().list(
            part="snippet",
            type="channel",
            q=keyword,
            maxResults=min(results_per_keyword, 50),
        )
        response = _execute_with_retries(request, f"searching competitors for '{keyword}'")

        for item in response.get("items", []):
            channel_id = item.get("snippet", {}).get("channelId") or item.get("id", {}).get("channelId")
            if not channel_id or channel_id == own_channel_id:
                continue

            snippet = item.get("snippet", {})
            thumbnail = snippet.get("thumbnails", {}).get("high", {}).get("url")
            if not thumbnail:
                thumbnail = snippet.get("thumbnails", {}).get("default", {}).get("url")

            if channel_id not in candidates:
                candidates[channel_id] = {
                    "channel_id": channel_id,
                    "channel_name": snippet.get("channelTitle") or snippet.get("title", ""),
                    "description": snippet.get("description", ""),
                    "thumbnail": thumbnail,
                    "channel_url": f"https://www.youtube.com/channel/{channel_id}",
                    "matched_keywords": [],
                }
            if keyword not in candidates[channel_id]["matched_keywords"]:
                candidates[channel_id]["matched_keywords"].append(keyword)

        if len(candidates) >= 15:
            break

    return list(candidates.values())[:15]


def enrich_competitor_candidates(
    candidates: list[dict],
    max_videos: int = settings.max_competitor_videos,
) -> list[dict]:
    if not candidates:
        return []

    youtube = get_youtube_client()
    enriched: dict[str, dict] = {}
    channel_ids = [candidate["channel_id"] for candidate in candidates]

    for start in range(0, len(channel_ids), 50):
        batch = channel_ids[start:start + 50]
        request = youtube.channels().list(
            part="snippet,statistics,contentDetails",
            id=",".join(batch),
        )
        response = _execute_with_retries(request, "retrieving competitor metadata")
        for channel in response.get("items", []):
            snippet = channel.get("snippet", {})
            statistics = channel.get("statistics", {})
            content_details = channel.get("contentDetails", {})
            thumbnails = snippet.get("thumbnails", {})
            thumbnail = (
                thumbnails.get("high", {}).get("url")
                or thumbnails.get("default", {}).get("url")
            )
            enriched[channel["id"]] = {
                "channel_id": channel["id"],
                "channel_name": snippet.get("title", ""),
                "description": snippet.get("description", ""),
                "thumbnail": thumbnail,
                "channel_url": f"https://www.youtube.com/channel/{channel['id']}",
                "subscriber_count": int(statistics["subscriberCount"]) if "subscriberCount" in statistics else None,
                "view_count": int(statistics["viewCount"]) if "viewCount" in statistics else None,
                "video_count": int(statistics["videoCount"]) if "videoCount" in statistics else None,
                "uploads_playlist_id": content_details.get("relatedPlaylists", {}).get("uploads"),
                "recent_videos": [],
            }

    merged_candidates = []
    for candidate in candidates:
        channel = enriched.get(candidate["channel_id"])
        if not channel:
            continue
        merged = {**candidate, **channel}
        merged["matched_keywords"] = candidate.get("matched_keywords", [])
        merged["recent_videos"] = []
        merged_candidates.append(merged)

    # Recent uploads are fetched for every candidate before ranking; doing it
    # concurrently removes most of the competitor-discovery wait.
    workers = max(1, min(settings.youtube_max_workers, len(merged_candidates)))
    with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="yt-videos") as executor:
        video_lists = list(executor.map(
            lambda merged: _load_recent_videos(merged, max_videos),
            merged_candidates,
        ))
    for merged, videos in zip(merged_candidates, video_lists):
        merged["recent_videos"] = videos
    return merged_candidates


def _load_recent_videos(merged: dict, max_videos: int) -> list[dict]:
    channel_id = merged["channel_id"]
    if not merged.get("uploads_playlist_id"):
        return []
    try:
        return get_recent_videos(
            merged["uploads_playlist_id"],
            max_videos=max_videos,
        )
    except HttpError as exc:
        status = getattr(exc.resp, "status", None)
        reasons = set(_http_error_reasons(exc))
        if status in (401, 403) or reasons & {
            "dailyLimitExceeded",
            "quotaExceeded",
            "userRateLimitExceeded",
        }:
            raise YouTubeApiError(
                "YouTube authentication or quota failure while retrieving competitor videos"
            ) from exc
        logger.warning(
            "Could not retrieve recent videos for competitor %s: %s",
            channel_id,
            exc,
        )
    except Exception as exc:
        logger.warning(
            "Could not retrieve recent videos for competitor %s: %s",
            channel_id,
            exc,
        )
    return []


def _channel_profile(channel: dict) -> str:
    parts = [
        channel.get("channel_name"),
        channel.get("description"),
    ]
    recent_videos = channel.get("recent_videos", channel.get("videos", []))
    video_titles = [video.get("title", "") for video in recent_videos if video.get("title")]
    niche = channel.get("niche_analysis", {})
    parts.extend([
        " ".join(video_titles),
        niche.get("primary_niche"),
        " ".join(niche.get("sub_niches", []) or []),
        " ".join(niche.get("search_keywords", []) or []),
        niche.get("content_style"),
    ])
    return "\n".join(str(part).strip() for part in parts if part and str(part).strip())


def _candidate_profile(candidate: dict) -> str:
    video_titles = [
        video.get("title", "")
        for video in candidate.get("recent_videos", [])
        if video.get("title")
    ]
    parts = [
        candidate.get("channel_name"),
        candidate.get("description"),
        " ".join(video_titles),
        " ".join(candidate.get("matched_keywords", []) or []),
    ]
    return "\n".join(str(part).strip() for part in parts if part and str(part).strip())


def rank_competitors(
    own_analysis: dict,
    candidates: list[dict],
    max_competitors: int,
    min_similarity: float = settings.min_competitor_similarity,
) -> list[dict]:
    if not candidates or max_competitors <= 0:
        return []

    own_channel = own_analysis.get("channel", {})
    niche = own_analysis.get("niche_analysis", {})
    own_profile = {
        **own_channel,
        "niche_analysis": niche,
        "recent_videos": own_analysis.get("videos", []),
    }

    own_text = _channel_profile(own_profile)
    usable_candidates_and_texts = [
        (candidate, _candidate_profile(candidate))
        for candidate in candidates
        if _candidate_profile(candidate)
    ]
    if not own_text or not usable_candidates_and_texts:
        return []

    own_embedding = embed_text(own_text)
    usable_candidates = [item[0] for item in usable_candidates_and_texts]
    candidate_texts = [item[1] for item in usable_candidates_and_texts]
    candidate_embeddings = embed_texts(candidate_texts)
    if own_embedding.size == 0 or candidate_embeddings.size == 0:
        return []

    own_vector = np.asarray(own_embedding, dtype=np.float32).reshape(1, -1)
    candidate_matrix = np.asarray(candidate_embeddings, dtype=np.float32)
    own_norm = np.linalg.norm(own_vector)
    candidate_norms = np.linalg.norm(candidate_matrix, axis=1)
    similarities = np.divide(
        candidate_matrix @ own_vector.T,
        candidate_norms[:, None] * max(float(own_norm), 1e-12),
    ).reshape(-1)

    ranked = []
    own_channel_id = own_channel.get("channel_id")
    for candidate, score in zip(usable_candidates, similarities):
        if candidate.get("channel_id") == own_channel_id:
            continue
        numeric_score = float(score)
        if numeric_score < min_similarity:
            continue
        ranked.append({**candidate, "similarity_score": numeric_score})

    ranked.sort(key=lambda item: item["similarity_score"], reverse=True)
    selected = ranked[:max_competitors]
    for index, competitor in enumerate(selected, start=1):
        competitor["rank"] = index
    return selected


def analyze_competitors(
    own_analysis: dict,
    max_competitors: int = settings.max_competitors,
    max_competitor_videos: int = settings.max_competitor_videos,
    max_comments_per_video: int = settings.max_comments_per_video,
) -> tuple[list[dict], list[dict], list[str], int]:
    warnings: list[str] = []
    niche = own_analysis.get("niche_analysis", {})
    keywords = niche.get("search_keywords", []) or []
    own_channel_id = own_analysis["channel"]["channel_id"]

    try:
        candidates = discover_competitor_candidates(
            search_keywords=keywords,
            own_channel_id=own_channel_id,
            max_keywords=settings.max_competitor_search_keywords,
            results_per_keyword=settings.competitor_results_per_keyword,
        )
    except YouTubeApiError:
        raise
    if not candidates:
        return [], [], ["No competitor candidates were discovered."], 0
    discovered_count = len(candidates)

    try:
        candidates = enrich_competitor_candidates(
            candidates,
            max_videos=max_competitor_videos,
        )
    except YouTubeApiError:
        raise
    candidate_count = discovered_count

    selected = rank_competitors(
        own_analysis=own_analysis,
        candidates=candidates,
        max_competitors=max_competitors,
        min_similarity=settings.min_competitor_similarity,
    )

    # Collect every competitor at once; the per-video worker budget is split
    # between competitors so total concurrency stays near YOUTUBE_MAX_WORKERS.
    per_competitor_workers = max(
        1, settings.youtube_max_workers // max(len(selected), 1)
    )
    workers = max(1, len(selected))
    with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="yt-competitors") as executor:
        outcomes = list(executor.map(
            lambda competitor: _collect_competitor_comments(
                competitor,
                max_comments_per_video,
                per_competitor_workers,
            ),
            selected,
        ))

    comments: list[dict] = []
    for competitor, (competitor_comments, competitor_warnings) in zip(selected, outcomes):
        warnings.extend(competitor_warnings)
        competitor["comments_collected"] = len(competitor_comments)
        comments.extend(competitor_comments)

    return selected, comments, warnings, candidate_count


def _collect_competitor_comments(
    competitor: dict,
    max_comments_per_video: int,
    max_workers: int,
) -> tuple[list[dict], list[str]]:
    warnings: list[str] = []
    reports: list[dict] = []
    # Per-video collection reports travel on the competitor record.
    competitor["collection_reports"] = reports
    try:
        return collect_channel_comments(
            channel=competitor,
            videos=competitor.get("recent_videos", []),
            source_type="competitor",
            max_comments_per_video=max_comments_per_video,
            warning_callback=warnings.append,
            max_workers=max_workers,
            collection_reports=reports,
        ), warnings
    except HttpError as exc:
        status = getattr(exc.resp, "status", None)
        reasons = set(_http_error_reasons(exc))
        if status in (401, 403) or reasons & {
            "dailyLimitExceeded",
            "quotaExceeded",
            "userRateLimitExceeded",
        }:
            raise YouTubeApiError(
                "YouTube authentication or quota failure while collecting competitor comments"
            ) from exc
        logger.warning(
            "Could not collect comments for competitor %s: %s",
            competitor["channel_id"],
            exc,
        )
    except Exception as exc:
        logger.warning(
            "Could not collect comments for competitor %s: %s",
            competitor["channel_id"],
            exc,
        )
    warnings.append(
        f"Comment collection partially failed for competitor {competitor['channel_id']}"
    )
    return [], warnings
