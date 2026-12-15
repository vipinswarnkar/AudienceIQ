from fastapi import FastAPI
from app.core.config import settings
from app.api.channel import router as channel_router
from app.api.chat import router as chat_router


app = FastAPI(
    title=f"{settings.app_name} API",
    description="AI-powered audience intelligence platform",
    version=settings.app_version
)
app.include_router(channel_router)
app.include_router(chat_router)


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
        "environment": settings.app_env
    }