from fastapi import APIRouter

from app.schemas.channel import (
    ChannelRequest,
    ChannelValidationResponse
)


router = APIRouter(
    prefix="/api/channel",
    tags=["Channel"]
)


@router.post(
    "/validate",
    response_model=ChannelValidationResponse
)
def validate_channel(request: ChannelRequest):

    return ChannelValidationResponse(
        valid=True,
        channel_url=request.channel_url,
        max_videos=request.max_videos
    )