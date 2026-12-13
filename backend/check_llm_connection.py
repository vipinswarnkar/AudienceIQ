from openai import OpenAI
from app.core.config import settings


client = OpenAI(
    base_url=settings.llm_base_url,
    api_key=settings.llm_api_key
)


response = client.chat.completions.create(
    model=settings.llm_model,
    messages=[
        {
            "role": "system",
            "content": "You are a YouTube audience analyst."
        },
        {
            "role": "user",
            "content": "Suggest 3 video topics for a Python programming channel."
        }
    ],
    temperature=0.3
)


print(response.choices[0].message.content)
