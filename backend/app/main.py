import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.analyses import recover_interrupted_jobs
from app.api.analyses import router as analyses_router
from app.api.channel import router as channel_router
from app.api.chat import router as chat_router
from app.core.config import settings
from app.services.llm_service import check_llm_connection

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    recovered = recover_interrupted_jobs()
    if recovered:
        logger.warning("Marked %s interrupted analysis job(s) as failed", recovered)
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
