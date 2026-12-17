import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.analyses import recover_interrupted_jobs
from app.api.analyses import router as analyses_router
from app.api.channel import router as channel_router
from app.api.chat import router as chat_router
from app.core.config import settings
from app.schemas.analysis import ANALYSIS_PRESETS, LIMIT_MAXIMUMS
from app.services.audience_analysis_service import _warm_embedding_model
from app.services.llm_service import check_llm_connection

# Show AudienceIQ's own progress and timing messages in the uvicorn terminal.
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    recovered = recover_interrupted_jobs()
    if recovered:
        logger.warning("Marked %s interrupted analysis job(s) as failed", recovered)
    if settings.preload_embedding_model:
        # Load the model now so the first chat question does not wait for it.
        threading.Thread(target=_warm_embedding_model, name="embedding-warmup", daemon=True).start()
    yield


app = FastAPI(
    title=f"{settings.app_name} API",
    description="AI-powered audience intelligence platform",
    version=settings.app_version,
    lifespan=lifespan,
)
app.include_router(channel_router)
app.include_router(chat_router)
app.include_router(analyses_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "message": f"Welcome to {settings.app_name} API",
        "version": settings.app_version
    }


@app.get("/api/settings")
def public_settings():
    """Non-secret configuration for the Settings page. Never returns keys."""
    fields = ("max_videos", "max_competitors", "max_competitor_videos", "max_comments_per_video")
    return {
        "presets": {name: dict(zip(fields, values)) for name, values in ANALYSIS_PRESETS.items()},
        "maximums": LIMIT_MAXIMUMS,
        "collection": {
            "youtube_max_workers": settings.youtube_max_workers,
            "max_comment_pages_per_video": settings.max_comment_pages_per_video,
            "recent_comment_fraction": settings.recent_comment_fraction,
            "youtube_cache_ttl_seconds": settings.youtube_cache_ttl_seconds,
            "analysis_job_timeout_seconds": settings.analysis_job_timeout_seconds,
        },
        "intelligence": {
            "max_cluster_comments": settings.max_cluster_comments,
            "min_theme_size": settings.min_theme_size,
            "theme_distance_threshold": settings.theme_distance_threshold,
            "themes_per_llm_call": settings.themes_per_llm_call,
            "max_llm_themes": settings.max_llm_themes,
        },
        "ai": {
            "model": settings.llm_model or None,
            "fallback_model_count": max(len(settings.llm_models) - 1, 0),
            "timeout_seconds": settings.llm_timeout_seconds,
            "max_retries": settings.llm_max_retries,
            "embedding_model": settings.embedding_model,
        },
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.app_name,
        "environment": settings.app_env,
        "llm_configured": bool(settings.llm_models and settings.llm_base_url),
        "llm_models": settings.llm_models,
    }


@app.get("/health/llm")
def llm_health_check():
    """Send a tiny prompt to each configured model and report which work."""
    return check_llm_connection()
