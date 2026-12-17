from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):

    # Application
    app_name: str = "AudienceIQ"
    app_version: str = "0.1.0"
    app_env: str = "development"

    # LLM (any OpenAI-compatible endpoint; nothing is hardcoded)
    llm_provider: str = "openai_compatible"
    llm_model: str = ""
    llm_base_url: str = ""
    llm_api_key: str = ""
    # Comma-separated models tried in order when the primary model is
    # unavailable or rate limited. Only models listed here are ever used,
    # so a paid model is never selected unless you configure it.
    llm_fallback_models: str = ""
    llm_temperature: float = 0.3
    llm_timeout_seconds: float = 60.0
    llm_max_retries: int = 2
    llm_retry_backoff_seconds: float = 1.0
    # Total seconds the analysis may spend on optional AI naming/ideas. When it
    # runs out, the remaining parts use rule-based results so the job finishes.
    intelligence_ai_budget_seconds: float = 150.0
    # Parallel AI calls during analysis (lower it if your provider rate limits).
    llm_max_concurrency: int = 3

    # YouTube
    youtube_api_key: str = ""

    # API
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:4173,http://127.0.0.1:4173"
    )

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
    # A running job is marked failed when it has reported no progress for
    # this many seconds (heartbeat timeout, not total runtime).
    analysis_job_timeout_seconds: int = 900
    youtube_max_workers: int = 8
    # Hard cap on commentThreads pages per video (1 quota unit each), so
    # duplicate-heavy sampling cannot spend unbounded quota.
    max_comment_pages_per_video: int = 6
    # Reuse YouTube API responses for this long (0 disables the cache).
    youtube_cache_ttl_seconds: int = 21600

    # Audience signal intelligence (Milestone 4)
    max_cluster_comments: int = 3000
    min_theme_size: int = 3
    theme_distance_threshold: float = 0.55
    representatives_per_theme: int = 5
    themes_per_llm_call: int = 8
    max_llm_themes: int = 24
    preload_embedding_model: bool = True
    min_retrieval_similarity: float | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


    @property
    def llm_models(self) -> list[str]:
        models: list[str] = []
        for model in [self.llm_model, *self.llm_fallback_models.split(",")]:
            model = model.strip()
            if model and model not in models:
                models.append(model)
        return models

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]


settings = Settings()
