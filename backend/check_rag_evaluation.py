import json
from pathlib import Path

from app.services.retrieval_service import retrieve_comments


dataset_id = "funcho_001"
evaluation_path = Path(__file__).resolve().parent / "tests" / "evaluation" / "rag_evaluation.json"

with evaluation_path.open(encoding="utf-8") as file:
    evaluation_items = json.load(file)

precision_at_k = []
recall_at_k = []
reciprocal_ranks = []

for item in evaluation_items:
    retrieval = retrieve_comments(
        query=item["question"],
        dataset_id=dataset_id,
        top_k=5,
    )
    relevant_ids = set(item["relevant_comment_ids"])
    retrieved_ids = [
        result["comment_id"]
        for result in retrieval["results"]
    ]
    retrieved_relevant = [
        comment_id
        for comment_id in retrieved_ids
        if comment_id in relevant_ids
    ]

    precision_at_k.append(
        len(retrieved_relevant) / len(retrieved_ids)
        if retrieved_ids
        else 0.0
    )
    recall_at_k.append(
        len(retrieved_relevant) / len(relevant_ids)
        if relevant_ids
        else 0.0
    )

    reciprocal_rank = 0.0
    for rank, comment_id in enumerate(retrieved_ids, start=1):
        if comment_id in relevant_ids:
            reciprocal_rank = 1.0 / rank
            break
    reciprocal_ranks.append(reciprocal_rank)

print(json.dumps({
    "dataset_id": dataset_id,
    "evaluation_items": len(evaluation_items),
    "precision_at_5": sum(precision_at_k) / len(precision_at_k),
    "recall_at_5": sum(recall_at_k) / len(recall_at_k),
    "mean_reciprocal_rank": sum(reciprocal_ranks) / len(reciprocal_ranks),
}, indent=2))
