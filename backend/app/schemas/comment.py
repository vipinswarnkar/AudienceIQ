from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class RawComment(BaseModel):
    model_config = ConfigDict(extra="allow")

    comment_id: str = Field(min_length=1)
    video_id: Optional[str] = None
    text: str = Field(default="")
    like_count: Optional[int] = None
    reply_count: Optional[int] = None
    published_at: Optional[str] = None
    updated_at: Optional[str] = None
    channel_id: Optional[str] = None
    channel_name: Optional[str] = None
    video_title: Optional[str] = None
    video_url: Optional[str] = None
    source_type: str


class ProcessedComment(BaseModel):
    model_config = ConfigDict(extra="allow")

    comment_id: str
    video_id: Optional[str] = None
    channel_id: Optional[str] = None
    channel_name: Optional[str] = None
    video_title: Optional[str] = None
    video_url: Optional[str] = None
    comment_url: Optional[str] = None
    source_type: str
    original_text: str
    cleaned_text: str
    embedding_text: str
    extracted_urls: list[str] = Field(default_factory=list)
    language: str
    script: str
    language_detection_method: str
    character_count: int
    word_count: int
    like_count: Optional[int] = None
    reply_count: Optional[int] = None
    published_at: Optional[str] = None
    updated_at: Optional[str] = None
    text_hash: str
    duplicate_text_count: int = 1
    is_noise: bool
    is_suspected_spam: bool
    quality_flags: list[str] = Field(default_factory=list)
    embedding_eligible: bool
    truncated: bool = False
    # "generic_praise", "specific_appreciation" or None (no praise).
    praise_type: Optional[str] = None


class PreprocessingStatistics(BaseModel):
    total_input_comments: int
    invalid_records: int
    duplicate_comment_ids_removed: int
    unique_comment_records: int
    embedding_eligible_comments: int
    embedding_ineligible_comments: int
    suspected_spam_comments: int
    noise_comments: int
    duplicate_text_groups: int
    own_comments: int
    competitor_comments: int
    language_distribution: dict[str, int] = Field(default_factory=dict)
    script_distribution: dict[str, int] = Field(default_factory=dict)
    quality_flag_distribution: dict[str, int] = Field(default_factory=dict)
    praise_distribution: dict[str, int] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)


class PreprocessingResult(BaseModel):
    processed_comments: list[ProcessedComment]
    statistics: PreprocessingStatistics
