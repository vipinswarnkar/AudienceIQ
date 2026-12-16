import numpy as np

import app.services.competitor_service as competitor_service
from app.services import embedding_service
from app.services.youtube_service import extract_channel_identifier


def test_extract_youtube_handle_without_at_prefix():
    assert extract_channel_identifier("@amaanpankar") == {
        "type": "handle",
        "value": "amaanpankar",
    }


def test_extract_youtube_handle_url_without_at_prefix():
    assert extract_channel_identifier(
        "https://www.youtube.com/@amaanpankar"
    ) == {
        "type": "handle",
        "value": "amaanpankar",
    }


class FakeSearch:
    def __init__(self, items):
        self.items = items

    def list(self, **kwargs):
        keyword = kwargs["q"]
        return FakeRequest([
            {
                "id": {"channelId": "UCsame"},
                "snippet": {
                    "channelTitle": "Own Channel",
                    "description": "own",
                    "thumbnails": {},
                },
            },
            {
                "id": {"channelId": f"UC{keyword.replace(' ', '')}"},
                "snippet": {
                    "channelTitle": f"Channel {keyword}",
                    "description": f"description for {keyword}",
                    "thumbnails": {},
                },
            },
        ])


class FakeRequest:
    def __init__(self, items):
        self.items = items

    def execute(self):
        return {"items": self.items}


class FakeYoutube:
    def search(self):
        return FakeSearch([])


def test_embedding_service_handles_empty_text(monkeypatch):
    monkeypatch.setattr(
        embedding_service,
        "get_embedding_model",
        lambda: object(),
    )
    assert embedding_service.embed_text("").size == 0
    assert embedding_service.embed_texts([]).shape == (0, 0)


def test_embedding_service_normalizes_model_output(monkeypatch):
    class FakeModel:
        def encode(self, texts, **kwargs):
            return np.array([[3.0, 4.0], [0.0, 2.0]])

    monkeypatch.setattr(
        embedding_service,
        "get_embedding_model",
        lambda: FakeModel(),
    )
    embeddings = embedding_service.embed_texts(["one", "two"])
    assert embeddings.shape == (2, 2)
    assert embeddings.dtype == np.float32


def test_competitor_discovery_deduplicates_and_excludes_own(monkeypatch):
    class Search:
        def list(self, **kwargs):
            keyword = kwargs["q"]
            return FakeRequest([
                {
                    "id": {"channelId": "UCown"},
                    "snippet": {"channelTitle": "Own", "description": "", "thumbnails": {}},
                },
                {
                    "id": {"channelId": "UCshared"},
                    "snippet": {"channelTitle": "Shared", "description": "", "thumbnails": {}},
                },
                {
                    "id": {"channelId": "UCshared"},
                    "snippet": {"channelTitle": "Shared", "description": "", "thumbnails": {}},
                },
            ])

    class Youtube:
        def search(self):
            return Search()

    monkeypatch.setattr(competitor_service, "get_youtube_client", lambda: Youtube())
    candidates = competitor_service.discover_competitor_candidates(
        ["tech", "tech", "", "education"],
        "UCown",
        max_keywords=3,
        results_per_keyword=5,
    )
    assert all(candidate["channel_id"] != "UCown" for candidate in candidates)
    assert len(candidates) == 1
    assert set(candidates[0]["matched_keywords"]) == {"tech", "education"}


def test_competitor_discovery_empty_keywords():
    assert competitor_service.discover_competitor_candidates(
        ["", "  "],
        "UCown",
    ) == []


def test_cosine_ranking_threshold_and_count(monkeypatch):
    own_analysis = {
        "channel": {
            "channel_id": "UCown",
            "channel_name": "Own",
            "description": "Hindi education",
        },
        "videos": [{"title": "Science learning"}],
        "niche_analysis": {
            "primary_niche": "Education",
            "sub_niches": ["Science"],
            "search_keywords": ["science education"],
            "content_style": "Tutorial",
        },
    }
    candidates = [
        {
            "channel_id": "UC1",
            "channel_name": "One",
            "description": "Science",
            "recent_videos": [{"title": "Physics"}],
            "matched_keywords": ["science"],
        },
        {
            "channel_id": "UC2",
            "channel_name": "Two",
            "description": "Cooking",
            "recent_videos": [{"title": "Recipes"}],
            "matched_keywords": ["cooking"],
        },
        {
            "channel_id": "UCown",
            "channel_name": "Own",
            "description": "Own",
            "recent_videos": [],
            "matched_keywords": [],
        },
    ]
    monkeypatch.setattr(
        competitor_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0]),
    )
    monkeypatch.setattr(
        competitor_service,
        "embed_texts",
        lambda texts: np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 0.0]]),
    )
    ranked = competitor_service.rank_competitors(
        own_analysis,
        candidates,
        max_competitors=1,
        min_similarity=0.35,
    )
    assert len(ranked) == 1
    assert ranked[0]["channel_id"] == "UC1"
    assert ranked[0]["rank"] == 1


def test_missing_metadata_is_handled(monkeypatch):
    own_analysis = {
        "channel": {"channel_id": "UCown", "channel_name": "Own"},
        "videos": [],
        "niche_analysis": {
            "primary_niche": "Tech",
            "sub_niches": [],
            "search_keywords": ["tech"],
            "content_style": "",
        },
    }
    candidates = [
        {
            "channel_id": "UC1",
            "channel_name": "One",
            "description": "",
            "recent_videos": [],
            "matched_keywords": ["tech"],
        }
    ]
    monkeypatch.setattr(
        competitor_service,
        "embed_text",
        lambda text: np.array([1.0, 0.0]),
    )
    monkeypatch.setattr(
        competitor_service,
        "embed_texts",
        lambda texts: np.array([[1.0, 0.0]]),
    )
    ranked = competitor_service.rank_competitors(
        own_analysis,
        candidates,
        max_competitors=3,
    )
    assert len(ranked) == 1


def test_combined_comment_deduplication(monkeypatch):
    import app.services.audience_analysis_service as audience_service
    import app.services.channel_analysis_service as channel_service

    own_analysis = {
        "channel": {
            "channel_id": "UCown",
            "channel_name": "Own",
        },
        "videos": [{"video_id": "V1", "title": "One", "url": "u"}],
        "niche_analysis": {"search_keywords": ["tech"]},
    }
    monkeypatch.setattr(
        audience_service,
        "analyze_channel",
        lambda channel_input, max_videos, **kwargs: own_analysis,
    )
    monkeypatch.setattr(
        audience_service,
        "collect_channel_comments",
        lambda **kwargs: [
            {"comment_id": "C1", "text": "same", "source_type": "own"},
        ],
    )
    monkeypatch.setattr(
        audience_service,
        "analyze_competitors",
        lambda **kwargs: (
            [{"channel_id": "UC1", "channel_name": "One", "recent_videos": []}],
            [
                {"comment_id": "C1", "text": "same", "source_type": "competitor"},
                {"comment_id": "C2", "text": "new", "source_type": "competitor"},
            ],
            [],
            1,
        ),
    )
    monkeypatch.setattr(
        audience_service,
        "index_comments",
        lambda comments, dataset_id: {
            "dataset_id": dataset_id,
            "indexed_comments": 0,
            "skipped_comments": len(comments),
        },
    )

    result = audience_service.run_audience_analysis(
        "@own",
        dataset_id="dataset_test",
    )
    assert result["statistics"]["total_comments"] == 2
    assert result["statistics"]["own_comments"] == 1
    assert result["statistics"]["competitor_comments"] == 1
    assert result["dataset_id"] == "dataset_test"
    assert result["indexing_statistics"]["dataset_id"] == "dataset_test"
