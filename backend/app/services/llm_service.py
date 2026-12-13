from langchain_openai import ChatOpenAI
from app.core.config import settings


def get_llm():

    return ChatOpenAI(
        model=settings.llm_model,
        api_key=settings.llm_api_key,
        base_url=settings.llm_base_url,
        temperature=0.3,
        timeout=60,
        max_retries=2
    )