import json

from app.services.youtube_service import (
    get_channel_details
)


channel_input = input(
    "Enter YouTube channel URL or handle: "
)

try:

    result = get_channel_details(channel_input)

    print(json.dumps(result, indent=4))

except ValueError as error:

    print("Error:", error)