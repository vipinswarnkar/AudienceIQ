import logging
import threading
import time
from typing import Any, Callable
from datetime import datetime, timezone
import uuid

from app.core.config import settings
from app.services.channel_analysis_service import analyze_channel
from app.services.comment_service import collect_channel_comments
from app.services.competitor_service import (
    YouTubeApiError,
    analyze_competitors,
)
from app.services.audience_signal_service import analyze_audience_signals
from app.services.channel_dna_service import build_channel_dna
from app.services.opportunity_service import generate_opportunities
from app.services.llm_service import llm_time_budget, run_parallel
from app.services.embedding_service import get_embedding_model
from app.services.niche_service import (
    NICHE_SOURCE_HEURISTIC,
    detect_niche_with_fallback,
)
from app.services.preprocessing_service import preprocess_comments
from app.services.vector_store_service import index_comments
from app.services.video_index_service import index_video_documents

logger = logging.getLogger(__name__)


def create_dataset_id(channel_id: str | None = None) -> str:
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    channel_slug = (
        "".join(character.lower() for character in (channel_id or "channel")
        if character.isalnum())
        or "channel"
    )
    return f"{channel_slug}_{timestamp}_{uuid.uuid4().hex[:12]}"


class AnalysisStageError(RuntimeError):
    """A pipeline stage failed. Data collected before it is kept."""

    def __init__(self, stage: str, message: str):
        super().__init__(message)
        self.stage = stage


# Stage name -> (progress percent at start, user-facing label)
STAGES: dict[str, tuple[int, str]] = {
    "channel": (5, "Fetching channel details and detecting niche"),
    "own_comments": (15, "Collecting comments from your videos"),
    "competitors": (40, "Discovering and ranking competitors"),
    "preprocessing": (75, "Preprocessing and validating audience comments"),
    "indexing": (82, "Generating embeddings and indexing audience data"),
    "intelligence": (90, "Building Channel DNA and audience insights"),
    "completed": (100, "Analysis completed"),
}

ProgressCallback = Callable[..., None]


def _report(
    progress_callback: ProgressCallback | None,
    stage: str,
    message: str | None = None,
    progress: int | None = None,
) -> None:
    if not progress_callback:
        return
    default_progress, label = STAGES[stage]
    progress_callback(
        message or label,
        stage=stage,
        progress=default_progress if progress is None else progress,
    )


def _warm_embedding_model() -> None:
    """Load the embedding model while YouTube requests are in flight."""
    try:
        get_embedding_model()
    except Exception as exc:  # noqa: BLE001 - indexing reports the real error
        logger.info("Embedding model warm-up skipped: %s", exc)


def collect_audience_data(
    channel_input: str,
    max_videos: int | None = None,
    max_competitors: int | None = None,
    max_competitor_videos: int | None = None,
    max_comments_per_video: int | None = None,
    progress_callback: ProgressCallback | None = None,
    warnings: list[str] | None = None,
) -> dict[str, Any]:
    """Stages 1-3: everything that costs YouTube API quota."""
    warnings = warnings if warnings is not None else []
    comments_per_video = max_comments_per_video or settings.max_comments_per_video

    _report(progress_callback, "channel")
    own_analysis = analyze_channel(
        channel_input,
        max_videos=max_videos or settings.max_own_videos,
        warning_callback=warnings.append,
    )

    own_videos = own_analysis.get("videos", [])
    _report(
        progress_callback,
        "own_comments",
        f"Collecting comments from {len(own_videos)} of your videos",
    )

    def own_progress(done: int, total: int) -> None:
        start, end = STAGES["own_comments"][0], STAGES["competitors"][0]
        _report(
            progress_callback,
            "own_comments",
            f"Collected comments from {done} of {total} of your videos",
            start + round((end - start) * done / max(total, 1)),
        )

    own_reports: list[dict] = []
    own_comments = collect_channel_comments(
        channel=own_analysis["channel"],
        videos=own_videos,
        source_type="own",
        max_comments_per_video=comments_per_video,
        warning_callback=warnings.append,
        progress_callback=own_progress,
        collection_reports=own_reports,
    )

    _report(progress_callback, "competitors")
    competitors, competitor_comments, competitor_warnings, candidate_count = analyze_competitors(
        own_analysis=own_analysis,
        max_competitors=max_competitors or settings.max_competitors,
        max_competitor_videos=max_competitor_videos or settings.max_competitor_videos,
        max_comments_per_video=comments_per_video,
    )
    warnings.extend(competitor_warnings)

    competitor_reports = [
        report
        for competitor in competitors
        for report in competitor.pop("collection_reports", None) or []
    ]

    combined_comments = []
    seen_comment_ids = set()
    for comment in own_comments + competitor_comments:
        comment_id = comment.get("comment_id")
        if comment_id and comment_id in seen_comment_ids:
            continue
        if comment_id:
            seen_comment_ids.add(comment_id)
        combined_comments.append(comment)

    return {
        "channel": own_analysis["channel"],
        "niche_analysis": own_analysis["niche_analysis"],
        "own_videos": own_videos,
        "competitors": competitors,
        "comments": combined_comments,
        "statistics": {
            "own_videos_analyzed": len(own_videos),
            "competitor_candidates_discovered": candidate_count,
            "competitors_selected": len(competitors),
            "competitor_videos_analyzed": sum(
                len(competitor.get("recent_videos", []))
                for competitor in competitors
            ),
            "own_comments": sum(
                1 for comment in combined_comments
                if comment.get("source_type") == "own"
            ),
            "competitor_comments": sum(
                1 for comment in combined_comments
                if comment.get("source_type") == "competitor"
            ),
            "total_comments": len(combined_comments),
            "requested_comments_per_video": comments_per_video,
            "collection": build_collection_statistics(
                own_reports + competitor_reports,
                combined_comments,
                comments_per_video,
                warnings,
            ),
        },
    }


SAMPLING_DESCRIPTION = (
    "Per video: relevance-ordered comments first, then the newest comments, "
    "then more relevance-ordered comments if recent ones ran out or were "
    "duplicates. Top-level comments only; replies are not collected. This is a "
    "sample and does not represent the whole audience."
)


def build_collection_statistics(
    reports: list[dict],
    combined_comments: list[dict],
    comments_per_video: int,
    warnings: list[str],
) -> dict[str, Any]:
    """Deterministic coverage numbers for the collection stage."""
    def videos_with(status: str) -> list[dict]:
        return [
            {"video_id": r.get("video_id"), "video_title": r.get("video_title"),
             "channel_name": r.get("channel_name"), "source_type": r.get("source_type")}
            for r in reports
            if r.get("status") == status
        ]

    collected = sum(r.get("collected", 0) for r in reports)
    cross_video_duplicates = sum(r.get("cross_video_duplicates", 0) for r in reports)
    by_strategy = {
        strategy: sum((r.get("by_strategy") or {}).get(strategy, 0) for r in reports)
        for strategy in ("relevance", "time")
    }
    return {
        "sampling_strategy": {
            "description": SAMPLING_DESCRIPTION,
            "recent_fraction": settings.recent_comment_fraction,
            "max_pages_per_video": settings.max_comment_pages_per_video,
            "comments_per_video": comments_per_video,
        },
        "videos_attempted": len(reports),
        "requested_comments": comments_per_video * len(reports),
        "collected_comments": collected,
        "unique_comments": len(combined_comments),
        "duplicates_skipped_within_videos": sum(
            r.get("duplicates_skipped", 0) for r in reports
        ),
        "duplicates_removed_across_videos": cross_video_duplicates
        + max(0, collected - cross_video_duplicates - len(combined_comments)),
        "comments_by_strategy": by_strategy,
        "own_comments": sum(
            1 for c in combined_comments if c.get("source_type") == "own"
        ),
        "competitor_comments": sum(
            1 for c in combined_comments if c.get("source_type") == "competitor"
        ),
        "videos_with_disabled_comments": videos_with("comments_disabled"),
        "videos_unavailable": videos_with("unavailable"),
        "videos_failed": videos_with("error"),
        "videos_below_limit": [
            {"video_id": r.get("video_id"), "video_title": r.get("video_title"),
             "collected": r.get("collected", 0), "reason": r.get("stop_reason")}
            for r in reports
            if r.get("status") == "ok" and r.get("collected", 0) < r.get("requested", 0)
        ],
        "api_pages_fetched": sum(r.get("pages_fetched", 0) for r in reports),
        "api_pages_from_cache": sum(r.get("cached_pages", 0) for r in reports),
        "per_video": reports,
        "warnings": list(warnings),
        "sample_note": SAMPLING_DESCRIPTION,
    }


def add_preprocessing_coverage(
    statistics: dict[str, Any],
    preprocessing_statistics: dict[str, Any],
    indexing_statistics: dict[str, Any] | None,
) -> dict[str, Any]:
    """Add eligible/skipped counts to the collection statistics."""
    collection = dict(statistics.get("collection") or {})
    unique = preprocessing_statistics.get("unique_comment_records", 0)
    eligible = preprocessing_statistics.get("embedding_eligible_comments", 0)
    collection.update({
        "eligible_comments": eligible,
        "skipped_comments": unique - eligible,
        "skipped_breakdown": {
            "suspected_spam": preprocessing_statistics.get("suspected_spam_comments", 0),
            "noise": preprocessing_statistics.get("noise_comments", 0),
            "emoji_only_reactions": (
                preprocessing_statistics.get("quality_flag_distribution") or {}
            ).get("emoji_only", 0),
            "invalid_records": preprocessing_statistics.get("invalid_records", 0),
        },
        "indexed_comments": (indexing_statistics or {}).get("indexed_comments", 0),
        "reused_embeddings": (indexing_statistics or {}).get("reused_embeddings", 0),
    })
    return {**statistics, "collection": collection}


def _disabled_preprocessing_statistics(comment_count: int) -> dict[str, Any]:
    return {
        "total_input_comments": comment_count,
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


def process_collected_data(
    collected: dict[str, Any],
    dataset_id: str,
    index_to_vector_store: bool = True,
    progress_callback: ProgressCallback | None = None,
    warnings: list[str] | None = None,
) -> dict[str, Any]:
    """Stages 4-5: preprocessing and indexing. Uses no YouTube quota, so it
    can be re-run from stored data after a failure."""
    warnings = warnings if warnings is not None else []
    combined_comments = collected.get("comments") or []

    if settings.comment_preprocessing_enabled:
        _report(progress_callback, "preprocessing")
        try:
            preprocessing_result = preprocess_comments(combined_comments)
        except Exception as exc:
            raise AnalysisStageError(
                "preprocessing", f"Comment preprocessing failed: {exc}"
            ) from exc
        processed_comments = [
            comment.model_dump(mode="json")
            for comment in preprocessing_result.processed_comments
        ]
        preprocessing_statistics = (
            preprocessing_result.statistics.model_dump(mode="json")
        )
    else:
        processed_comments = []
        preprocessing_statistics = _disabled_preprocessing_statistics(
            len(combined_comments)
        )
        warnings.append("Comment preprocessing is disabled by configuration.")

    if index_to_vector_store:
        _report(progress_callback, "indexing")
        try:
            indexing_statistics = index_comments(
                comments=processed_comments,
                dataset_id=dataset_id,
            )
            own_video_index = index_video_documents(
                videos=collected.get("own_videos") or [],
                dataset_id=dataset_id,
                source_type="own",
                channel_name=(collected.get("channel") or {}).get("channel_name", ""),
            )
            competitor_video_indexes = [
                index_video_documents(
                    videos=competitor.get("recent_videos", []),
                    dataset_id=dataset_id,
                    source_type="competitor",
                    channel_name=competitor.get("channel_name", ""),
                )
                for competitor in collected.get("competitors") or []
            ]
            indexing_statistics["own_videos_indexed"] = (
                own_video_index["indexed_videos"]
            )
            indexing_statistics["competitor_videos_indexed"] = sum(
                item["indexed_videos"] for item in competitor_video_indexes
            )
        except RuntimeError as exc:
            raise AnalysisStageError(
                "indexing",
                f"Embedding or vector indexing failed for dataset '{dataset_id}': {exc}",
            ) from exc
    else:
        indexing_statistics = {
            "dataset_id": dataset_id,
            "total_comments": len(processed_comments),
            "indexed_comments": 0,
            "skipped_comments": len(processed_comments),
            "indexing_enabled": False,
            "warning": "Vector indexing was disabled for this analysis.",
        }
        warnings.append("Vector indexing was disabled for this analysis.")

    intelligence = build_intelligence(
        collected,
        processed_comments,
        dataset_id,
        progress_callback=progress_callback,
        warnings=warnings,
        use_vector_store=index_to_vector_store,
    )

    return {
        **intelligence,
        "channel": collected.get("channel") or {},
        "niche_analysis": collected.get("niche_analysis") or {},
        "own_videos": collected.get("own_videos") or [],
        "competitors": collected.get("competitors") or [],
        "comments": combined_comments,
        "processed_comments": processed_comments,
        "preprocessing_statistics": preprocessing_statistics,
        "dataset_id": dataset_id,
        "indexing_statistics": indexing_statistics,
        "statistics": add_preprocessing_coverage(
            collected.get("statistics") or {},
            preprocessing_statistics,
            indexing_statistics,
        ),
        "warnings": warnings,
        "status": "completed",
    }


def build_intelligence(
    collected: dict[str, Any],
    processed_comments: list[dict[str, Any]],
    dataset_id: str,
    progress_callback: ProgressCallback | None = None,
    warnings: list[str] | None = None,
    use_vector_store: bool = True,
    llm: Any = None,
) -> dict[str, Any]:
    """Milestones 3-5: Channel DNA, audience signals, content opportunities.

    Each part degrades on its own: an AI failure becomes a warning and a
    rule-based result, never a failed analysis.
    """
    warnings = warnings if warnings is not None else []
    budget = settings.intelligence_ai_budget_seconds
    started = time.monotonic()
    _report(progress_callback, "intelligence", "Building Channel DNA and finding audience themes", 92)

    # Channel DNA and audience themes do not depend on each other, so their AI
    # calls run at the same time. Both share one time budget; anything the
    # model has not finished by then falls back to rule-based results.
    with llm_time_budget(budget * 0.6):
        (channel_dna, dna_warnings), (audience_signals, signal_warnings) = run_parallel([
            lambda: build_channel_dna(
                collected.get("channel") or {},
                collected.get("niche_analysis") or {},
                collected.get("own_videos") or [],
                llm=llm,
            ),
            lambda: analyze_audience_signals(
                processed_comments,
                dataset_id,
                channel_name=(collected.get("channel") or {}).get("channel_name", ""),
                use_vector_store=use_vector_store,
                llm=llm,
            ),
        ], max_workers=2)
    warnings.extend(dna_warnings)
    warnings.extend(signal_warnings)
    logger.info("Channel DNA and audience themes took %.1f s", time.monotonic() - started)

    _report(progress_callback, "intelligence", "Turning audience signals into content opportunities", 96)
    with llm_time_budget(budget * 0.4):
        opportunities, opportunity_warnings = generate_opportunities(
            audience_signals,
            channel_dna,
            collected.get("own_videos") or [],
            collected.get("competitors") or [],
            llm=llm,
        )
    warnings.extend(opportunity_warnings)
    logger.info("Audience intelligence stage took %.1f s in total", time.monotonic() - started)
    return {
        "channel_dna": channel_dna,
        "audience_signals": audience_signals,
        "opportunities": opportunities,
    }


def run_audience_analysis(
    channel_input: str,
    dataset_id: str | None = None,
    index_to_vector_store: bool = True,
    max_videos: int | None = None,
    max_competitors: int | None = None,
    max_competitor_videos: int | None = None,
    max_comments_per_video: int | None = None,
    progress_callback: ProgressCallback | None = None,
    checkpoint_callback: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """Run the full pipeline.

    ``checkpoint_callback`` receives the collected YouTube data as soon as
    collection finishes, so it can be persisted before the slower and more
    failure-prone AI stages run.
    """
    warnings: list[str] = []

    if dataset_id is not None:
        if not isinstance(dataset_id, str) or not dataset_id.strip():
            raise ValueError("Dataset ID cannot be empty")
        dataset_id = dataset_id.strip()

    if index_to_vector_store and settings.preload_embedding_model:
        threading.Thread(
            target=_warm_embedding_model,
            name="embedding-warmup",
            daemon=True,
        ).start()

    collected = collect_audience_data(
        channel_input,
        max_videos=max_videos,
        max_competitors=max_competitors,
        max_competitor_videos=max_competitor_videos,
        max_comments_per_video=max_comments_per_video,
        progress_callback=progress_callback,
        warnings=warnings,
    )
    collected["warnings"] = warnings
    if checkpoint_callback:
        checkpoint_callback(collected)

    snapshot_id = dataset_id or create_dataset_id(
        collected["channel"].get("channel_id")
    )
    return process_collected_data(
        collected,
        snapshot_id,
        index_to_vector_store=index_to_vector_store,
        progress_callback=progress_callback,
        warnings=warnings,
    )


def retry_ai_stages(
    stored: dict[str, Any],
    dataset_id: str,
    progress_callback: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Re-run the AI stages on stored YouTube data without new API calls.

    Re-detects the niche with the LLM if it previously fell back to keywords,
    then re-runs preprocessing and indexing.
    """
    warnings: list[str] = []
    collected = dict(stored)
    niche = collected.get("niche_analysis") or {}
    if niche.get("source") == NICHE_SOURCE_HEURISTIC or not niche:
        _report(progress_callback, "channel", "Retrying AI niche detection")
        channel = collected.get("channel") or {}
        new_niche, warning = detect_niche_with_fallback(
            channel_name=channel.get("channel_name", ""),
            description=channel.get("description", ""),
            video_titles=[
                video.get("title", "") for video in collected.get("own_videos") or []
            ],
        )
        collected["niche_analysis"] = new_niche
        if warning:
            warnings.append(warning)
    return process_collected_data(
        collected,
        dataset_id,
        progress_callback=progress_callback,
        warnings=warnings,
    )
