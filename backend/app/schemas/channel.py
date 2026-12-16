from pydantic import BaseModel, Field


class ChannelRequest(BaseModel):

    channel_url: str = Field(
        min_length=5,
        description="YouTube channel URL or handle"
    )

    max_videos: int = Field(
        default=10,
        ge=1,
        le=20
    )


class ChannelValidationResponse(BaseModel):

    valid: bool
    channel_url: str
    max_videos: int