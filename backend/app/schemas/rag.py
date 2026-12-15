from typing import Any, Optional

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
    original_comment: str
    channel_name: Optional[str] = None
    video_title: Optional[str] = None
    video_url: Optional[str] = None
    comment_url: Optional[str] = None
    source_type: Optional[str] = None
    like_count: Optional[int] = None
    cosine_similarity: Optional[float] = None


class RetrievedEvidence(BaseModel):
    evidence_id: str
    record_id: str
    comment_id: Optional[str] = None
    original_text: str
    channel_name: Optional[str] = None
    video_title: Optional[str] = None
    video_url: Optional[str] = None
    comment_url: Optional[str] = None
    source_type: Optional[str] = None
    like_count: Optional[int] = None
    cosine_similarity: float
    cosine_distance: float
    rank: int


class ChatResponse(BaseModel):
    answer: str
    citations: list[Citation] = Field(default_factory=list)
    retrieved_evidence: list[RetrievedEvidence] = Field(default_factory=list)
    retrieved_count: int = 0
    chat_session_id: str
    warnings: list[str] = Field(default_factory=list)
    status: str = "completed"
