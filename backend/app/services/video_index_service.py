from typing import Any

from app.core.config import settings
from app.database.chroma_client import get_chroma_client
from app.services.embedding_service import embed_texts


VIDEO_COLLECTION_NAME = "audience_videos"
VIDEO_INDEX_SCHEMA_VERSION = "audienceiq-videos-v1"


def get_videos_collection():
    return get_chroma_client().get_or_create_collection(
        name=VIDEO_COLLECTION_NAME,
        configuration={"hnsw": {"space": "cosine"}},
        embedding_function=None,
        metadata={
            "embedding_model": settings.embedding_model,
            "index_schema_version": VIDEO_INDEX_SCHEMA_VERSION,
            "distance_metric": "cosine",
        },
    )


def index_video_documents(
    videos: list[dict[str, Any]],
    dataset_id: str,
    source_type: str,
    channel_name: str,
) -> dict[str, Any]:
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise ValueError("Dataset ID cannot be empty")
    if source_type not in {"own", "competitor"}:
        raise ValueError("Invalid video source type")
    if not isinstance(videos, list):
        raise ValueError("Videos must be provided as a list")

    documents = []
    metadatas = []
    ids = []
    seen_video_ids = set()
    for video in videos:
        video_id = video.get("video_id")
        title = video.get("title")
        if not isinstance(video_id, str) or not video_id.strip():
            continue
        if not isinstance(title, str) or not title.strip():
            continue
        video_id = video_id.strip()
        if video_id in seen_video_ids:
            continue
        seen_video_ids.add(video_id)

        description = str(video.get("description") or "").strip()
        document = (
            f"Video title: {title.strip()}\n"
            f"Channel: {channel_name}\n"
            f"Description: {description[:5000]}"
        )
        metadata = {
            "dataset_id": dataset_id.strip(),
            "document_type": f"{source_type}_video",
            "source_type": source_type,
            "video_id": video_id,
            "video_title": title.strip()[:1000],
            "channel_name": channel_name[:500] if channel_name else "",
            "published_at": str(video.get("published_at") or ""),
            "video_url": str(video.get("url") or ""),
            "description": description[:5000],
        }
        for field in ("view_count", "like_count", "comment_count"):
            value = video.get(field)
            if isinstance(value, int) and not isinstance(value, bool):
                metadata[field] = value
        documents.append(document)
        metadatas.append(metadata)
        ids.append(f"{dataset_id.strip()}:{source_type}:video:{video_id}")

    if documents:
        embeddings = embed_texts(documents)
        collection = get_videos_collection()
        collection.upsert(
            ids=ids,
            documents=documents,
            embeddings=embeddings.tolist(),
            metadatas=metadatas,
        )
        indexed_count = len(documents)
    else:
        indexed_count = 0

    return {
        "dataset_id": dataset_id.strip(),
        "source_type": source_type,
        "indexed_videos": indexed_count,
        "skipped_videos": len(videos) - indexed_count,
    }


def delete_video_dataset(dataset_id: str) -> int:
    if not isinstance(dataset_id, str) or not dataset_id.strip():
        raise ValueError("Dataset ID cannot be empty")
    collection = get_videos_collection()
    existing = collection.get(
        where={"dataset_id": dataset_id.strip()},
        include=["metadatas"],
    )
    deleted_count = len(existing.get("ids", []))
    if deleted_count:
        collection.delete(where={"dataset_id": dataset_id.strip()})
    return deleted_count
