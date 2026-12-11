from fastapi import FastAPI
from app.core.config import settings
from app.api.channel import router as channel_router


app = FastAPI(
    title=f"{settings.app_name} API",
    description="AI-powered audience intelligence platform",
    version=settings.app_version
)
app.include_router(channel_router)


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