from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from sqlalchemy import JSON, DateTime, Integer, String, Text, create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app.core.config import settings


class AnalysisBase(DeclarativeBase):
    pass


class AnalysisRecord(AnalysisBase):
    __tablename__ = "audience_analyses"

    analysis_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    dataset_id: Mapped[str] = mapped_column(String(255), nullable=False, unique=True, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending", index=True)
    channel_input: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    niche_analysis: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    competitors: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    recent_videos: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    raw_comments: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    processed_comments: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    statistics: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    preprocessing_statistics: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    indexing_statistics: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    warnings: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    # Audience intelligence (Milestones 3-8), each persisted so chat questions
    # never recompute them.
    channel_dna: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    audience_signals: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    opportunities: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    content_briefs: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    status_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Pipeline stage currently running (or the one that failed) and 0-100 progress.
    stage: Mapped[str | None] = mapped_column(String(32), nullable=True)
    progress: Mapped[int | None] = mapped_column(Integer, nullable=True)
    failed_stage: Mapped[str | None] = mapped_column(String(32), nullable=True)
    # Normalized channel input, used to reject duplicate concurrent jobs.
    channel_key: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


if settings.database_url.startswith("sqlite:///"):
    Path(settings.database_url.removeprefix("sqlite:///")).parent.mkdir(
        parents=True, exist_ok=True
    )

analysis_engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False} if settings.database_url.startswith("sqlite") else {},
)
AnalysisSessionLocal = sessionmaker(bind=analysis_engine, expire_on_commit=False)
AnalysisBase.metadata.create_all(analysis_engine)


def ensure_analysis_schema() -> None:
    inspector = inspect(analysis_engine)
    if "audience_analyses" not in inspector.get_table_names():
        return
    columns = {
        column["name"]
        for column in inspector.get_columns("audience_analyses")
    }
    added_columns = {
        "status_message": "TEXT",
        "stage": "VARCHAR(32)",
        "progress": "INTEGER",
        "failed_stage": "VARCHAR(32)",
        "channel_key": "VARCHAR(255)",
        "channel_dna": "JSON",
        "audience_signals": "JSON",
        "opportunities": "JSON",
        "content_briefs": "JSON",
    }
    with analysis_engine.begin() as connection:
        for name, column_type in added_columns.items():
            if name not in columns:
                connection.execute(
                    text(
                        f"ALTER TABLE audience_analyses ADD COLUMN {name} {column_type}"
                    )
                )


ensure_analysis_schema()


def get_analysis_session() -> Iterator[Session]:
    session = AnalysisSessionLocal()
    try:
        yield session
    finally:
        session.close()
