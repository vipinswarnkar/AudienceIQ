from googleapiclient.discovery import build
from app.core.config import settings
import json


youtube = build(
    "youtube",
    "v3",
    developerKey=settings.youtube_api_key
)


response = youtube.channels().list(
    part="snippet,statistics,contentDetails",
    forHandle="@Google"
).execute()


print(json.dumps(response, indent=4))