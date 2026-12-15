import json
import time
import sys

from app.services.retrieval_service import retrieve_comments


if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


dataset_id = "funcho_001"
questions = [
    "What video topics is the audience requesting?",
    "Which RAG or AI projects should the channel explain next?",
    "What questions or complaints do viewers have about Python?",
]

for question in questions:
    started_at = time.monotonic()
    result = retrieve_comments(
        query=question,
        dataset_id=dataset_id,
        top_k=5,
        filters={"source_type": "own"},
    )
    elapsed = time.monotonic() - started_at

    print(f"\nQuestion: {question}")
    print(f"Retrieved: {result['retrieved_count']}")
    print(f"Time: {elapsed:.2f} seconds")

    for item in result["results"]:
        metadata = item["metadata"]
        print(
            json.dumps(
                {
                    "rank": item["rank"],
                    "comment_id": item["comment_id"],
                    "channel_name": metadata.get("channel_name"),
                    "video_title": metadata.get("video_title"),
                    "cosine_distance": round(item["cosine_distance"], 6),
                    "cosine_similarity": round(item["cosine_similarity"], 6),
                    "text": item["original_text"],
                },
                ensure_ascii=False,
            )
        )
