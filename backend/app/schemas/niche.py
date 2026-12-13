from pydantic import BaseModel, Field


class NicheAnalysis(BaseModel):

    primary_niche: str = Field(
        description="Main niche of the YouTube channel"
    )

    sub_niches: list[str] = Field(
        description="Relevant sub-niches of the channel"
    )

    target_audience: str = Field(
        description="Likely target audience"
    )

    content_style: str = Field(
        description="Style of content published"
    )

    language: str = Field(
        description="Likely primary language of content"
    )

    search_keywords: list[str] = Field(
        description="Keywords for discovering similar YouTube channels"
    )