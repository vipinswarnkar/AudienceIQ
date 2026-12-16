import app.services.youtube_service as youtube_service


class CommentPageRequest:
    def __init__(self, response):
        self.response = response

    def execute(self, **kwargs):
        return self.response


class CommentThreads:
    def __init__(self, pages):
        self.pages = pages
        self.calls = []

    def list(self, **kwargs):
        self.calls.append(kwargs)
        key = (kwargs["order"], kwargs.get("pageToken"))
        return CommentPageRequest(self.pages[key])


class FakeYoutube:
    def __init__(self, pages):
        self.threads = CommentThreads(pages)

    def commentThreads(self):
        return self.threads


def _item(comment_id):
    return {
        "snippet": {
            "topLevelComment": {
                "id": comment_id,
                "snippet": {
                    "textDisplay": f"Comment {comment_id}",
                    "likeCount": 1,
                    "publishedAt": "2026-01-01T00:00:00Z",
                    "updatedAt": "2026-01-01T00:00:00Z",
                },
            },
            "totalReplyCount": 0,
        },
    }


def test_comments_mix_relevance_and_recent_pages_without_duplicate_ids(monkeypatch):
    youtube = FakeYoutube({
        ("relevance", None): {
            "items": [_item("C1"), _item("C2")],
            "nextPageToken": "more-relevance",
        },
        ("time", None): {
            "items": [_item("C2"), _item("C3")],
            "nextPageToken": "more-recent",
        },
        ("time", "more-recent"): {
            "items": [_item("C4")],
        },
    })
    monkeypatch.setattr(youtube_service, "get_youtube_client", lambda: youtube)

    comments = youtube_service.get_video_comments(
        video_id="video",
        max_comments=4,
        recent_fraction=0.5,
    )

    assert [comment["comment_id"] for comment in comments] == [
        "C1", "C2", "C3", "C4"
    ]
    assert [call["order"] for call in youtube.threads.calls] == [
        "relevance", "time", "time"
    ]
    # Quota is per request, so full pages are always requested.
    assert youtube.threads.calls[0]["maxResults"] == 100
