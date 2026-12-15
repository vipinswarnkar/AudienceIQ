import logging
from typing import Any
from datetime import datetime, timezone
import uuid

from app.core.config import settings
from app.services.channel_analysis_service import analyze_channel
from app.services.comment_service import collect_channel_comments
from app.services.competitor_service import (
    YouTubeApiError,
    analyze_competitors,
)
from app.services.preprocessing_service import preprocess_comments
from app.services.vector_store_service import index_comments

logger = logging.getLogger(__name__)


def create_dataset_id(channel_id: str | None = None) -> str:
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    channel_slug = (
        "".join(character.lower() for character in (channel_id or "channel")
        if character.isalnum())
        or "channel"
    )
    return f"{channel_slug}_{timestamp}_{uuid.uuid4().hex[:12]}"


def run_audience_analysis(
    channel_input: str,
    dataset_id: str | None = None,
    index_to_vector_store: bool = True,
) -> dict[str, Any]:
    warnings: list[str] = []

    if dataset_id is not None:
        if not isinstance(dataset_id, str) or not dataset_id.strip():
            raise ValueError("Dataset ID cannot be empty")
        dataset_id = dataset_id.strip()

    try:
        own_analysis = analyze_channel(
            channel_input,
            max_videos=settings.max_own_videos,
        )
    except ValueError as exc:
        raise ValueError(str(exc)) from exc

    own_videos = own_analysis.get("videos", [])
    own_comments = collect_channel_comments(
        channel=own_analysis["channel"],
        videos=own_videos,
        source_type="own",
        max_comments_per_video=settings.max_comments_per_video,
    )

    try:
        competitors, competitor_comments, competitor_warnings, candidate_count = analyze_competitors(
            own_analysis=own_analysis,
        )
        warnings.extend(competitor_warnings)
    except YouTubeApiError as exc:
        raise

    combined_comments = []
    seen_comment_ids = set()
    for comment in own_comments + competitor_comments:
        comment_id = comment.get("comment_id")
        if comment_id and comment_id in seen_comment_ids:
            continue
        if comment_id:
            seen_comment_ids.add(comment_id)
        combined_comments.append(comment)

    own_comment_count = sum(
        1 for comment in combined_comments
        if comment.get("source_type") == "own"
    )
    competitor_comment_count = sum(
        1 for comment in combined_comments
        if comment.get("source_type") == "competitor"
    )

    if settings.comment_preprocessing_enabled:
        preprocessing_result = preprocess_comments(combined_comments)
        processed_comments = [
            comment.model_dump(mode="json")
            for comment in preprocessing_result.processed_comments
        ]
        preprocessing_statistics = (
            preprocessing_result.statistics.model_dump(mode="json")
        )
    else:
        processed_comments = []
        preprocessing_statistics = {
            "total_input_comments": len(combined_comments),
            "invalid_records": 0,
            "duplicate_comment_ids_removed": 0,
            "unique_comment_records": 0,
            "embedding_eligible_comments": 0,
            "embedding_ineligible_comments": 0,
            "suspected_spam_comments": 0,
            "noise_comments": 0,
            "duplicate_text_groups": 0,
            "own_comments": 0,
            "competitor_comments": 0,
            "language_distribution": {},
            "script_distribution": {},
            "quality_flag_distribution": {},
            "warnings": ["Comment preprocessing is disabled by configuration."],
        }
        warnings.append("Comment preprocessing is disabled by configuration.")

    snapshot_id = dataset_id or create_dataset_id(
        own_analysis["channel"].get("channel_id")
    )

    indexing_statistics: dict[str, Any] | None = None
    if index_to_vector_store:
        try:
            indexing_statistics = index_comments(
                comments=processed_comments,
                dataset_id=snapshot_id,
            )
        except RuntimeError as exc:
            raise RuntimeError(
                f"Embedding or vector indexing failed for dataset '{snapshot_id}'"
            ) from exc
    else:
        indexing_statistics = {
            "dataset_id": snapshot_id,
            "total_comments": len(processed_comments),
            "indexed_comments": 0,
            "skipped_comments": len(processed_comments),
            "indexing_enabled": False,
            "warning": "Vector indexing was disabled for this analysis.",
        }
        warnings.append("Vector indexing was disabled for this analysis.")

    return {
        "channel": own_analysis["channel"],
        "niche_analysis": own_analysis["niche_analysis"],
        "own_videos": own_videos,
        "competitors": competitors,
        "comments": combined_comments,
        "processed_comments": processed_comments,
        "preprocessing_statistics": preprocessing_statistics,
        "dataset_id": snapshot_id,
        "indexing_statistics": indexing_statistics,
        "statistics": {
            "own_videos_analyzed": len(own_videos),
            "competitor_candidates_discovered": candidate_count,
            "competitors_selected": len(competitors),
            "competitor_videos_analyzed": sum(
                len(competitor.get("recent_videos", []))
                for competitor in competitors
            ),
            "own_comments": own_comment_count,
            "competitor_comments": competitor_comment_count,
            "total_comments": len(combined_comments),
        },
        "warnings": warnings,
        "status": "completed",
    }
