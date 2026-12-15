import json
import time
from pathlib import Path

from app.services.vector_store_service import (
    index_comments,
    get_comments_collection,
    get_indexing_stats,
)


dataset_path = (
    Path(__file__).resolve().parent
    / "data"
    / "processed_comments.json"
)


with open(dataset_path, encoding="utf-8") as file:
    dataset = json.load(file)


comments = dataset["processed_comments"]

dataset_id = "funcho_001"

print("Total loaded comments:", len(comments))

print("\nStarting indexing...")

start_time = time.monotonic()


result = index_comments(
    comments=comments,
    dataset_id=dataset_id
)


elapsed_time = time.monotonic() - start_time

print("\nIndexing result:")

print(json.dumps(result, indent=2))

print(f"\nTime taken: {elapsed_time:.2f} seconds")


collection = get_comments_collection()

stored_records = collection.get(
    where={"dataset_id": dataset_id},
    include=["metadatas"]
)

print(
    "Dataset records:",
    len(stored_records["ids"])
)

print(
    "Total collection records:",
    collection.count()
)

print(
    "\nIndexing statistics:",
    json.dumps(
        get_indexing_stats(dataset_id),
        indent=2,
        ensure_ascii=False,
    )
)