import threading
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select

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
    create_dataset_id,
    run_audience_analysis,
)


router = APIRouter(prefix="/api/analyses", tags=["Analyses"])
running_jobs: set[str] = set()
jobs_lock = threading.Lock()


def expire_stale_job(record: AnalysisRecord) -> None:
    if record.status not in {"pending", "running"}:
        return
    updated_at = record.updated_at
    if updated_at.tzinfo is None:
        updated_at = updated_at.replace(tzinfo=timezone.utc)
    elapsed = datetime.now(timezone.utc) - updated_at
    if elapsed.total_seconds() >= settings.analysis_job_timeout_seconds:
        record.status = "failed"
        record.error_message = (
            "Analysis timed out because it exceeded "
            f"{settings.analysis_job_timeout_seconds} seconds"
        )
        record.warnings = [record.error_message]
        record.updated_at = datetime.now(timezone.utc)


def utc_string(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.isoformat()


def update_analysis_status_message(
    analysis_id: str,
    status_message: str,
) -> None:
    with AnalysisSessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if record and record.status in {"pending", "running"}:
            record.status = "running"
            record.status_message = status_message
            record.updated_at = datetime.now(timezone.utc)
            session.commit()


def record_to_response(record: AnalysisRecord) -> AnalysisRecordResponse:
    return AnalysisRecordResponse(
        analysis_id=record.analysis_id,
        dataset_id=record.dataset_id,
        status=record.status,
        channel=record.channel or {},
        niche_analysis=record.niche_analysis or {},
        competitors=record.competitors or [],
        recent_videos=record.recent_videos or [],
        processed_comments=record.processed_comments or [],
        statistics=record.statistics or {},
        preprocessing_statistics=record.preprocessing_statistics or {},
        indexing_statistics=record.indexing_statistics or {},
        warnings=record.warnings or [],
        status_message=getattr(record, "status_message", None),
        created_at=utc_string(record.created_at),
        updated_at=utc_string(record.updated_at),
    )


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
        with AnalysisSessionLocal() as session:
            record = session.get(AnalysisRecord, analysis_id)
            if record:
                record.status = "running"
                record.status_message = "Starting audience analysis"
                record.updated_at = datetime.now(timezone.utc)
                session.commit()

        result = run_audience_analysis(
            channel_url,
            dataset_id=dataset_id,
            index_to_vector_store=True,
            max_videos=max_videos,
            max_competitors=max_competitors,
            max_competitor_videos=max_competitor_videos,
            max_comments_per_video=max_comments_per_video,
            progress_callback=lambda message, record_id=analysis_id: update_analysis_status_message(
                record_id,
                message,
            ),
        )

        with AnalysisSessionLocal() as session:
            record = session.get(AnalysisRecord, analysis_id)
            if record:
                if record.status == "failed":
                    session.commit()
                    return
                record.status = "completed"
                record.status_message = "Analysis completed"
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
                record.error_message = None
                record.updated_at = datetime.now(timezone.utc)
                session.commit()
    except Exception as exc:
        with AnalysisSessionLocal() as session:
            record = session.get(AnalysisRecord, analysis_id)
            if record:
                record.status = "failed"
                record.error_message = str(exc)
                record.warnings = [str(exc)]
                record.status_message = "Analysis failed"
                record.updated_at = datetime.now(timezone.utc)
                session.commit()
    finally:
        with jobs_lock:
            running_jobs.discard(analysis_id)


@router.post("", status_code=202)
def start_analysis(request: AnalysisCreateRequest) -> AnalysisStatusResponse:
    analysis_id = str(uuid.uuid4())
    dataset_id = create_dataset_id()

    with AnalysisSessionLocal() as session:
        record = AnalysisRecord(
            analysis_id=analysis_id,
            dataset_id=dataset_id,
            status="pending",
            channel_input=request.channel_url,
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

    with jobs_lock:
        running_jobs.add(analysis_id)

    thread = threading.Thread(
        target=run_analysis_job,
        args=(
            analysis_id,
            dataset_id,
            request.channel_url,
            request.max_videos or settings.max_own_videos,
            request.max_competitors or settings.max_competitors,
            request.max_competitor_videos or settings.max_competitor_videos,
            request.max_comments_per_video or settings.max_comments_per_video,
        ),
        daemon=True,
        name=f"audience-analysis-{analysis_id}",
    )
    thread.start()

    return AnalysisStatusResponse(
        analysis_id=analysis_id,
        dataset_id=dataset_id,
        status="pending",
        warnings=[],
    )


@router.get("", response_model=AnalysisListResponse)
def list_analyses(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> AnalysisListResponse:
    with AnalysisSessionLocal() as session:
        total = len(session.scalars(select(AnalysisRecord)).all())
        records = session.scalars(
            select(AnalysisRecord)
            .order_by(AnalysisRecord.created_at.desc())
            .limit(limit)
            .offset(offset)
        ).all()
        for record in records:
            expire_stale_job(record)
        session.commit()
        items = [record_to_response(record) for record in records]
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
            status_message=getattr(record, "status_message", None),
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
            "sample_limitations": "Collected comments are a relevance-ordered sample, not a complete audience survey.",
        }
