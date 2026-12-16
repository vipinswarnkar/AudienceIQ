from fastapi import FastAPI
from app.core.config import settings
from app.api.channel import router as channel_router
from app.api.chat import router as chat_router
from app.api.analyses import router as analyses_router
from fastapi.middleware.cors import CORSMiddleware


app = FastAPI(
    title=f"{settings.app_name} API",
    description="AI-powered audience intelligence platform",
    version=settings.app_version
)
app.include_router(channel_router)
app.include_router(chat_router)
app.include_router(analyses_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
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
        "environment": settings.app_env
    }