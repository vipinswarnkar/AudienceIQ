from app.services.youtube_service import (
    extract_channel_identifier
)


inputs = [
    "@Google",
    "https://www.youtube.com/@Google",
    "https://youtube.com/@Google/videos",
    "youtube.com/@Google",
    "https://instagram.com/google"
]


for channel in inputs:

    try:
        result = extract_channel_identifier(channel)

        print(channel)
        print(result)

    except ValueError as error:
        print("Error:", error)

    print("-" * 40)