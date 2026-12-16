from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    question: str = Field(min_length=1)
    dataset_id: str = Field(min_length=1)
    chat_session_id: Optional[str] = None
    filters: dict[str, Any] = Field(default_factory=dict)
    top_k: int = Field(default=10, ge=1, le=50)


class Citation(BaseModel):
    evidence_id: str
    comment_id: Optional[str] = None
    original_comment: Optional[str] = None
    original_text: Optional[str] = None
    document_type: Optional[str] = None
    channel_name: Optional[str] = None
    video_title: Optional[str] = None
    video_id: Optional[str] = None
    video_url: Optional[str] = None
    comment_url: Optional[str] = None
    source_type: Optional[str] = None
    like_count: Optional[int] = None
    view_count: Optional[int] = None
    comment_count: Optional[int] = None
    description: Optional[str] = None
    published_at: Optional[str] = None
    cosine_similarity: Optional[float] = None


class RetrievedEvidence(BaseModel):
    evidence_id: str
    record_id: str
    comment_id: Optional[str] = None
    original_text: str
    document_type: Optional[str] = None
    channel_name: Optional[str] = None
    video_title: Optional[str] = None
    video_id: Optional[str] = None
    video_url: Optional[str] = None
    comment_url: Optional[str] = None
    source_type: Optional[str] = None
    like_count: Optional[int] = None
    view_count: Optional[int] = None
    comment_count: Optional[int] = None
    description: Optional[str] = None
    published_at: Optional[str] = None
    cosine_similarity: float
    cosine_distance: float
    rank: int


class ContentRecommendation(BaseModel):
    title: str
    topic: str
    format: str
    description: str
    why_it_fits: str
    basis: Literal[
        "audience_demand",
        "inferred_interest",
        "audience_preference",
        "content_continuation",
        "competitor_inspired",
        "niche_based",
    ]
    evidence_references: list[str] = Field(default_factory=list)
    hook: str = ""
    differentiation_angle: str = ""
    evidence_limitations: str = ""
    # "llm" for model-written ideas, "template" for the deterministic
    # fallback used when no model is available.
    generated_by: Literal["llm", "template"] = "llm"


class ChatResponse(BaseModel):
    answer: str
    citations: list[Citation] = Field(default_factory=list)
    retrieved_evidence: list[RetrievedEvidence] = Field(default_factory=list)
    retrieved_count: int = 0
    chat_session_id: str
    warnings: list[str] = Field(default_factory=list)
    status: str = "completed"
    intent: str = "general"
    recommendations: list[ContentRecommendation] = Field(default_factory=list)
    # Set when the message refined a content brief (e.g. "Make the O2 brief funnier").
    brief: Optional[dict[str, Any]] = None


class BriefRefineRequest(BaseModel):
    instruction: str = Field(min_length=3, max_length=1000)
