import threading
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import defer

from app.database.analysis_database import AnalysisRecord, AnalysisSessionLocal
from app.core.config import settings
from app.schemas.analysis import (
    AnalysisCreateRequest,
    AnalysisListResponse,
    AnalysisRecordResponse,
    AnalysisStatusResponse,
    CommentListResponse,
)
from app.services.audience_analysis_service import (
    STAGES,
    AnalysisStageError,
    create_dataset_id,
    retry_ai_stages,
    run_audience_analysis,
)
from app.schemas.rag import BriefRefineRequest
from app.services.brief_service import BriefNotFoundError, generate_brief, refine_brief
from app.services.llm_service import LLMError
from app.services.youtube_service import extract_channel_identifier


router = APIRouter(prefix="/api/analyses", tags=["Analyses"])
running_jobs: set[str] = set()
jobs_lock = threading.Lock()

ACTIVE_STATUSES = {"pending", "running"}
# Stages after which collected YouTube data is stored and can be reprocessed.
RETRYABLE_STAGES = {"preprocessing", "indexing", "intelligence", "interrupted"}


def normalize_channel_key(channel_input: str) -> str:
    """Normalize a channel input so the same channel maps to one job key."""
    try:
        identifier = extract_channel_identifier(channel_input)
        return f"{identifier['type']}:{identifier['value'].casefold()}"
    except ValueError:
        return channel_input.strip().casefold().rstrip("/")


def expire_stale_job(record: AnalysisRecord) -> None:
    """Fail a job whose heartbeat (``updated_at``) is older than the timeout.

    Progress updates refresh the heartbeat, so long but healthy jobs are not
    killed; only jobs that stopped reporting are.
    """
    if record.status not in ACTIVE_STATUSES:
        return
    updated_at = record.updated_at
    if updated_at.tzinfo is None:
        updated_at = updated_at.replace(tzinfo=timezone.utc)
    elapsed = datetime.now(timezone.utc) - updated_at
    if elapsed.total_seconds() >= settings.analysis_job_timeout_seconds:
        record.status = "failed"
        record.failed_stage = record.stage or "unknown"
        record.error_message = (
            "Analysis timed out because it reported no progress for "
            f"{settings.analysis_job_timeout_seconds} seconds "
            f"(last stage: {record.stage or 'unknown'})"
        )
        record.status_message = "Analysis timed out"
        record.warnings = [*(record.warnings or []), record.error_message]
        record.updated_at = datetime.now(timezone.utc)


def recover_interrupted_jobs() -> int:
    """Mark jobs left running by a previous server process as failed.

    Their background threads died with the old process, so without this they
    would look "running" until the timeout. Collected data is kept and the job
    can be retried when it was checkpointed.
    """
    recovered = 0
    with AnalysisSessionLocal() as session:
        records = session.scalars(
            select(AnalysisRecord).where(AnalysisRecord.status.in_(ACTIVE_STATUSES))
        ).all()
        for record in records:
            if record.analysis_id in running_jobs:
                continue
            has_data = bool(record.raw_comments)
            record.status = "failed"
            record.failed_stage = "interrupted" if has_data else (record.stage or "unknown")
            record.error_message = (
                "The server restarted while this analysis was running."
                + (" Collected YouTube data was kept; retry to finish it." if has_data else "")
            )
            record.status_message = "Analysis interrupted"
            record.updated_at = datetime.now(timezone.utc)
            recovered += 1
        session.commit()
    return recovered


def utc_string(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def update_analysis_progress(
    analysis_id: str,
    status_message: str,
    stage: str | None = None,
    progress: int | None = None,
) -> None:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record and record.status in ACTIVE_STATUSES:
            record.status = "running"
            record.status_message = status_message
            if stage:
                record.stage = stage
            if progress is not None:
                record.progress = max(record.progress or 0, min(progress, 99))
            record.updated_at = datetime.now(timezone.utc)
            session.commit()


# Backwards-compatible name used by earlier code and scripts.
update_analysis_status_message = update_analysis_progress


def is_retryable(record: AnalysisRecord) -> bool:
    return (
        record.status == "failed"
        and record.failed_stage in RETRYABLE_STAGES
        and bool(record.raw_comments or record.recent_videos)
    ) or (
        record.status == "completed"
        and (record.niche_analysis or {}).get("source") == "heuristic_fallback"
    )


def record_to_response(
    record: AnalysisRecord,
    include_comments: bool = True,
) -> AnalysisRecordResponse:
    return AnalysisRecordResponse(
        analysis_id=record.analysis_id,
        dataset_id=record.dataset_id,
        status=record.status,
        channel=record.channel or {},
        niche_analysis=record.niche_analysis or {},
        competitors=record.competitors or [],
        recent_videos=record.recent_videos or [],
        processed_comments=(record.processed_comments or []) if include_comments else [],
        statistics=record.statistics or {},
        preprocessing_statistics=record.preprocessing_statistics or {},
        indexing_statistics=record.indexing_statistics or {},
        warnings=record.warnings or [],
        status_message=record.status_message,
        stage=record.stage,
        progress=record.progress,
        failed_stage=record.failed_stage,
        error_message=record.error_message,
        retryable=is_retryable(record),
        channel_dna=record.channel_dna or {},
        audience_signals=(record.audience_signals or {}) if include_comments else {},
        opportunities=(record.opportunities or {}) if include_comments else {},
        created_at=utc_string(record.created_at),
        updated_at=utc_string(record.updated_at),
    )


def _save_checkpoint(analysis_id: str, collected: dict[str, Any]) -> None:
    """Persist collected YouTube data before the AI stages run."""
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            return
        record.channel = collected.get("channel") or {}
        record.niche_analysis = collected.get("niche_analysis") or {}
        record.competitors = collected.get("competitors") or []
        record.recent_videos = collected.get("own_videos") or []
        record.raw_comments = collected.get("comments") or []
        record.statistics = collected.get("statistics") or {}
        record.warnings = list(collected.get("warnings") or [])
        record.updated_at = datetime.now(timezone.utc)
        session.commit()


def _save_result(analysis_id: str, result: dict[str, Any]) -> None:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            return
        # A job the heartbeat timeout marked failed can still finish; its
        # results are real, so they are kept rather than discarded.
        record.status = "completed"
        record.status_message = STAGES["completed"][1]
        record.stage = "completed"
        record.progress = 100
        record.failed_stage = None
        record.channel = result.get("channel") or {}
        record.niche_analysis = result.get("niche_analysis") or {}
        record.competitors = result.get("competitors") or []
        record.recent_videos = result.get("own_videos") or []
        record.raw_comments = result.get("comments") or []
        record.processed_comments = result.get("processed_comments") or []
        record.statistics = result.get("statistics") or {}
        record.preprocessing_statistics = result.get("preprocessing_statistics") or {}
        record.indexing_statistics = result.get("indexing_statistics") or {}
        record.warnings = result.get("warnings") or []
        for field in ("channel_dna", "audience_signals", "opportunities"):
            if field in result:
                setattr(record, field, result.get(field))
        record.error_message = None
        record.updated_at = datetime.now(timezone.utc)
        session.commit()


def _save_failure(analysis_id: str, exc: Exception) -> None:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            return
        stage = getattr(exc, "stage", None) or record.stage or "unknown"
        record.status = "failed"
        record.failed_stage = stage
        record.error_message = str(exc)
        record.warnings = [*(record.warnings or []), str(exc)]
        record.status_message = f"Analysis failed during {stage}"
        record.updated_at = datetime.now(timezone.utc)
        session.commit()


def _progress_callback(analysis_id: str):
    def callback(message: str, stage: str | None = None, progress: int | None = None):
        update_analysis_progress(analysis_id, message, stage, progress)
    return callback


def run_analysis_job(
    analysis_id: str,
    dataset_id: str,
    channel_url: str,
    max_videos: int,
    max_competitors: int,
    max_competitor_videos: int,
    max_comments_per_video: int,
) -> None:
    try:
        update_analysis_progress(analysis_id, "Starting audience analysis", "channel", 1)
        result = run_audience_analysis(
            channel_url,
            dataset_id=dataset_id,
            index_to_vector_store=True,
            max_videos=max_videos,
            max_competitors=max_competitors,
            max_competitor_videos=max_competitor_videos,
            max_comments_per_video=max_comments_per_video,
            progress_callback=_progress_callback(analysis_id),
            checkpoint_callback=lambda collected: _save_checkpoint(analysis_id, collected),
        )
        _save_result(analysis_id, result)
    except Exception as exc:  # noqa: BLE001 - every failure is recorded
        _save_failure(analysis_id, exc)
    finally:
        with jobs_lock:
            running_jobs.discard(analysis_id)


def run_retry_job(analysis_id: str) -> None:
    try:
        with AnalysisSessionLocal() as session:
            record = session.get(AnalysisRecord, analysis_id)
            stored = {
                "channel": record.channel or {},
                "niche_analysis": record.niche_analysis or {},
                "own_videos": record.recent_videos or [],
                "competitors": record.competitors or [],
                "comments": record.raw_comments or [],
                "statistics": record.statistics or {},
            }
            dataset_id = record.dataset_id
        result = retry_ai_stages(
            stored,
            dataset_id,
            progress_callback=_progress_callback(analysis_id),
        )
        _save_result(analysis_id, result)
    except Exception as exc:  # noqa: BLE001
        _save_failure(analysis_id, exc)
    finally:
        with jobs_lock:
            running_jobs.discard(analysis_id)


def _start_thread(target, analysis_id: str, args: tuple) -> None:
    thread = threading.Thread(
        target=target,
        args=args,
        daemon=True,
        name=f"audience-analysis-{analysis_id}",
    )
    thread.start()


@router.post("", status_code=202)
def start_analysis(request: AnalysisCreateRequest) -> AnalysisStatusResponse:
    channel_key = normalize_channel_key(request.channel_url)

    with jobs_lock:
        with AnalysisSessionLocal() as session:
            existing = session.scalars(
                select(AnalysisRecord)
                .options(defer(AnalysisRecord.raw_comments), defer(AnalysisRecord.processed_comments))
                .where(
                    AnalysisRecord.channel_key == channel_key,
                    AnalysisRecord.status.in_(ACTIVE_STATUSES),
                )
                .order_by(AnalysisRecord.created_at.desc())
            ).first()
            if existing is not None:
                expire_stale_job(existing)
                session.commit()
            if existing is not None and existing.status in ACTIVE_STATUSES:
                return AnalysisStatusResponse(
                    analysis_id=existing.analysis_id,
                    dataset_id=existing.dataset_id,
                    status=existing.status,
                    warnings=existing.warnings or [],
                    status_message=existing.status_message,
                    stage=existing.stage,
                    progress=existing.progress,
                    reused_existing_job=True,
                )

            analysis_id = str(uuid.uuid4())
            dataset_id = create_dataset_id()
            record = AnalysisRecord(
                analysis_id=analysis_id,
                dataset_id=dataset_id,
                status="pending",
                channel_input=request.channel_url,
                channel_key=channel_key,
                stage="queued",
                progress=0,
                status_message="Queued",
                channel={},
                niche_analysis={},
                competitors=[],
                recent_videos=[],
                raw_comments=[],
                processed_comments=[],
                statistics={},
                preprocessing_statistics={},
                indexing_statistics={},
                warnings=[],
            )
            session.add(record)
            session.commit()
        running_jobs.add(analysis_id)

    _start_thread(
        run_analysis_job,
        analysis_id,
        (
            analysis_id,
            dataset_id,
            request.channel_url,
            request.max_videos or settings.max_own_videos,
            request.max_competitors or settings.max_competitors,
            request.max_competitor_videos or settings.max_competitor_videos,
            request.max_comments_per_video or settings.max_comments_per_video,
        ),
    )

    return AnalysisStatusResponse(
        analysis_id=analysis_id,
        dataset_id=dataset_id,
        status="pending",
        warnings=[],
        stage="queued",
        progress=0,
        status_message="Queued",
    )


@router.post("/{analysis_id}/retry", status_code=202)
def retry_analysis(analysis_id: str) -> AnalysisStatusResponse:
    """Re-run the AI stages (niche detection, preprocessing, indexing) on the
    stored YouTube data, without spending YouTube API quota again."""
    with jobs_lock:
        with AnalysisSessionLocal() as session:
            record = session.get(AnalysisRecord, analysis_id)
            if record is None:
                raise HTTPException(status_code=404, detail="Analysis not found")
            if record.status in ACTIVE_STATUSES or analysis_id in running_jobs:
                raise HTTPException(status_code=409, detail="Analysis is already running")
            if not is_retryable(record):
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "This analysis has no stored YouTube data to reprocess. "
                        "Start a new analysis instead."
                    ),
                )
            record.status = "running"
            record.stage = "preprocessing"
            record.progress = STAGES["preprocessing"][0]
            record.status_message = "Retrying AI stages with stored YouTube data"
            record.error_message = None
            record.updated_at = datetime.now(timezone.utc)
            session.commit()
            response = AnalysisStatusResponse(
                analysis_id=record.analysis_id,
                dataset_id=record.dataset_id,
                status=record.status,
                stage=record.stage,
                progress=record.progress,
                status_message=record.status_message,
            )
        running_jobs.add(analysis_id)
    _start_thread(run_retry_job, analysis_id, (analysis_id,))
    return response


@router.get("", response_model=AnalysisListResponse)
def list_analyses(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> AnalysisListResponse:
    with AnalysisSessionLocal() as session:
        total = session.scalar(select(func.count()).select_from(AnalysisRecord)) or 0
        records = session.scalars(
            select(AnalysisRecord)
            .options(
                defer(AnalysisRecord.raw_comments),
                defer(AnalysisRecord.processed_comments),
            )
            .order_by(AnalysisRecord.created_at.desc())
            .limit(limit)
            .offset(offset)
        ).all()
        for record in records:
            expire_stale_job(record)
        session.commit()
        # History rows never need every comment; the detail endpoint has them.
        items = [
            record_to_response(record, include_comments=False)
            for record in records
        ]
    return AnalysisListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{analysis_id}", response_model=AnalysisRecordResponse)
def get_analysis(analysis_id: str) -> AnalysisRecordResponse:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found")
        expire_stale_job(record)
        session.commit()
        return record_to_response(record)


@router.get("/{analysis_id}/status", response_model=AnalysisStatusResponse)
def get_analysis_status(analysis_id: str) -> AnalysisStatusResponse:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found")
        expire_stale_job(record)
        session.commit()
        return AnalysisStatusResponse(
            analysis_id=record.analysis_id,
            dataset_id=record.dataset_id,
            status=record.status,
            channel_name=record.channel.get("channel_name") if record.channel else None,
            warnings=record.warnings or [],
            status_message=record.status_message,
            stage=record.stage,
            progress=record.progress,
            failed_stage=record.failed_stage,
            error_message=record.error_message,
            retryable=is_retryable(record),
            created_at=utc_string(record.created_at),
            updated_at=utc_string(record.updated_at),
        )


@router.get("/{analysis_id}/competitors")
def get_analysis_competitors(analysis_id: str) -> dict[str, Any]:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found")
        return {
            "analysis_id": record.analysis_id,
            "dataset_id": record.dataset_id,
            "status": record.status,
            "competitors": record.competitors or [],
        }


@router.get("/{analysis_id}/comments", response_model=CommentListResponse)
def get_analysis_comments(
    analysis_id: str,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    source_type: str | None = None,
    language: str | None = None,
    search: str | None = None,
    quality: str | None = Query(default=None, pattern="^(all|eligible|noise|spam)$"),
) -> CommentListResponse:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found")
        comments = record.processed_comments or []

    filtered = comments
    if source_type:
        filtered = [
            comment for comment in filtered
            if comment.get("source_type") == source_type
        ]
    if language:
        filtered = [
            comment for comment in filtered
            if comment.get("language") == language
        ]
    quality_flags = {
        "eligible": "embedding_eligible",
        "noise": "is_noise",
        "spam": "is_suspected_spam",
    }
    if quality in quality_flags:
        flag = quality_flags[quality]
        filtered = [comment for comment in filtered if comment.get(flag) is True]
    if search:
        needle = search.lower()
        filtered = [
            comment for comment in filtered
            if needle in str(comment.get("original_text") or "").lower()
            or needle in str(comment.get("cleaned_text") or "").lower()
        ]

    total = len(filtered)
    return CommentListResponse(
        items=filtered[offset:offset + limit],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{analysis_id}/statistics")
def get_analysis_statistics(analysis_id: str) -> dict[str, Any]:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found")

        comments = record.processed_comments or []
        languages: dict[str, int] = {}
        for comment in comments:
            language = comment.get("language") or "unknown"
            languages[language] = languages.get(language, 0) + 1

        own_count = sum(
            1 for comment in comments
            if comment.get("source_type") == "own"
        )
        competitor_count = sum(
            1 for comment in comments
            if comment.get("source_type") == "competitor"
        )
        eligible_count = sum(
            1 for comment in comments
            if comment.get("embedding_eligible") is True
        )
        noise_count = sum(
            1 for comment in comments
            if comment.get("is_noise") is True
        )
        spam_count = sum(
            1 for comment in comments
            if comment.get("is_suspected_spam") is True
        )
        top_liked = sorted(
            comments,
            key=lambda comment: int(comment.get("like_count") or 0),
            reverse=True,
        )[:10]

        return {
            "analysis_id": record.analysis_id,
            "dataset_id": record.dataset_id,
            "total_collected_comments": len(record.raw_comments or []),
            "own_audience_comments": own_count,
            "competitor_audience_comments": competitor_count,
            "eligible_comments": eligible_count,
            "indexed_comments": (
                record.indexing_statistics or {}
            ).get("indexed_comments", 0),
            "language_distribution": languages,
            "noise_comments": noise_count,
            "spam_comments": spam_count,
            "competitor_count": len(record.competitors or []),
            "video_count": len(record.recent_videos or [])
                + sum(
                    len(competitor.get("recent_videos") or [])
                    for competitor in record.competitors or []
                ),
            "top_liked_comments": top_liked,
            "language_detection_note": "Language labels are heuristic and may be imperfect.",
            "sample_limitations": (
                "Collected comments are a sample of relevance-ordered and recent "
                "top-level comments, not a complete audience survey."
            ),
            "praise_distribution": (
                record.preprocessing_statistics or {}
            ).get("praise_distribution", {}),
            "collection": (record.statistics or {}).get("collection", {}),
        }


@router.get("/{analysis_id}/insights")
def get_analysis_insights(analysis_id: str) -> dict[str, Any]:
    """Channel DNA, audience signals and content opportunities."""
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found")
        return {
            "analysis_id": record.analysis_id,
            "dataset_id": record.dataset_id,
            "status": record.status,
            "channel_dna": record.channel_dna or {},
            "audience_signals": record.audience_signals or {},
            "opportunities": record.opportunities or {},
            "content_briefs": record.content_briefs or {},
            "collection": (record.statistics or {}).get("collection", {}),
        }


@router.post("/{analysis_id}/opportunities/{opportunity_id}/brief")
def create_content_brief(
    analysis_id: str,
    opportunity_id: str,
    regenerate: bool = False,
) -> dict[str, Any]:
    try:
        return generate_brief(analysis_id, opportunity_id, regenerate=regenerate)
    except BriefNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{analysis_id}/opportunities/{opportunity_id}/brief")
def read_content_brief(analysis_id: str, opportunity_id: str) -> dict[str, Any]:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Analysis not found")
        brief = (record.content_briefs or {}).get(opportunity_id)
    if brief is None:
        raise HTTPException(status_code=404, detail="No brief generated for this opportunity yet")
    return brief


@router.post("/{analysis_id}/opportunities/{opportunity_id}/brief/refine")
def refine_content_brief(
    analysis_id: str,
    opportunity_id: str,
    request: BriefRefineRequest,
) -> dict[str, Any]:
    try:
        return refine_brief(analysis_id, opportunity_id, request.instruction)
    except BriefNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except LLMError as exc:
        raise HTTPException(status_code=503, detail=f"The AI model is unavailable ({exc.kind}).") from exc
