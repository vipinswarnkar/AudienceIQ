from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):

    # Application
    app_name: str = "AudienceIQ"
    app_version: str = "0.1.0"
    app_env: str = "development"

    # LLM
    llm_provider: str = "qwen"
    llm_model: str = ""
    llm_base_url: str = ""
    llm_api_key: str = ""

    # YouTube
    youtube_api_key: str = ""

    # Database
    database_url: str = "sqlite:///./data/audienceiq.db"
    chroma_path: str = "./data/chroma"

    # Embeddings
    embedding_model: str = (
        "sentence-transformers/"
        "paraphrase-multilingual-MiniLM-L12-v2"
    )

    # Analysis limits
    max_own_videos: int = 10
    max_competitors: int = 3
    max_competitor_videos: int = 5
    max_comments_per_video: int = 50
    recent_comment_fraction: float = 0.25
    max_competitor_search_keywords: int = 3
    competitor_results_per_keyword: int = 5
    min_competitor_similarity: float = 0.35
    embedding_device: str = "cpu"
    comment_preprocessing_enabled: bool = True
    flag_promotional_spam: bool = True
    exclude_emoji_only_from_embeddings: bool = True
    max_comment_text_length: int = 10000
    rag_context_limit: int = 8
    rag_history_limit: int = 6
    rag_min_cosine_similarity: float = 0.20
    analysis_job_timeout_seconds: int = 900
    min_retrieval_similarity: float | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
