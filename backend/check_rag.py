import json
import time

from app.services.rag_service import run_rag


dataset_id = "funcho_001"
questions = [
    "What video topics are viewers repeatedly requesting?",
    "Which audience problems are mentioned most often?",
]

for question in questions:
    started_at = time.monotonic()
    result = run_rag(
        question=question,
        dataset_id=dataset_id,
        top_k=5,
    )
    elapsed = time.monotonic() - started_at

    print(f"\nQuestion: {question}")
    print(f"Status: {result['status']}")
    print(f"Retrieved evidence: {result['retrieved_count']}")
    print(f"Execution time: {elapsed:.2f} seconds")
    print("Answer:")
    print(result["answer"])
    print("Citations:")
    print(json.dumps(result["citations"], ensure_ascii=False, indent=2))
