from typing import Any, Optional

from pydantic import BaseModel, Field, model_validator


# (own videos, competitors, videos per competitor, comments per video)
ANALYSIS_PRESETS = {
    "quick": (3, 2, 3, 20),
    "standard": (10, 3, 5, 50),
    "deep": (20, 5, 10, 100),
}
LIMIT_MAXIMUMS = {"max_videos": 20, "max_competitors": 5, "max_competitor_videos": 10, "max_comments_per_video": 100}


class AnalysisCreateRequest(BaseModel):
    channel_url: str = Field(min_length=5)
    preset: str = Field(default="standard", pattern="^(quick|standard|deep)$")
    max_videos: Optional[int] = Field(default=None, ge=1, le=20)
    max_competitors: Optional[int] = Field(default=None, ge=1, le=5)
    max_competitor_videos: Optional[int] = Field(default=None, ge=1, le=10)
    max_comments_per_video: Optional[int] = Field(default=None, ge=1, le=100)

    @model_validator(mode="after")
    def apply_preset_defaults(self):
        preset_limits = ANALYSIS_PRESETS[self.preset]
        for field_name, default_value in zip(
            (
                "max_videos",
                "max_competitors",
                "max_competitor_videos",
                "max_comments_per_video",
            ),
            preset_limits,
        ):
            if getattr(self, field_name) is None:
                setattr(self, field_name, default_value)
        return self


class AnalysisStatusResponse(BaseModel):
    analysis_id: str
    dataset_id: str
    status: str
    channel_name: Optional[str] = None
    warnings: list[str] = Field(default_factory=list)
    # True when an identical analysis was already running and its id was
    # returned instead of starting a duplicate job.
    reused_existing_job: bool = False
    status_message: Optional[str] = None
    stage: Optional[str] = None
    progress: Optional[int] = None
    failed_stage: Optional[str] = None
    error_message: Optional[str] = None
    retryable: bool = False
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class AnalysisRecordResponse(BaseModel):
    analysis_id: str
    dataset_id: str
    status: str
    channel: dict[str, Any] = Field(default_factory=dict)
    niche_analysis: dict[str, Any] = Field(default_factory=dict)
    competitors: list[dict[str, Any]] = Field(default_factory=list)
    recent_videos: list[dict[str, Any]] = Field(default_factory=list)
    processed_comments: list[dict[str, Any]] = Field(default_factory=list)
    statistics: dict[str, Any] = Field(default_factory=dict)
    channel_dna: dict[str, Any] = Field(default_factory=dict)
    audience_signals: dict[str, Any] = Field(default_factory=dict)
    opportunities: dict[str, Any] = Field(default_factory=dict)
    preprocessing_statistics: dict[str, Any] = Field(default_factory=dict)
    indexing_statistics: dict[str, Any] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)
    status_message: Optional[str] = None
    stage: Optional[str] = None
    progress: Optional[int] = None
    failed_stage: Optional[str] = None
    error_message: Optional[str] = None
    retryable: bool = False
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class AnalysisListResponse(BaseModel):
    items: list[AnalysisRecordResponse]
    total: int
    limit: int
    offset: int


class CommentListResponse(BaseModel):
    items: list[dict[str, Any]]
    total: int
    limit: int
    offset: int
