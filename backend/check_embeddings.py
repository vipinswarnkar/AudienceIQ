import numpy as np

from app.services.embedding_service import (
    embed_text,
    embed_texts,
    get_embedding_model
)

comments = [
    "Please make a video about RAG",
    "Bhai Python sikhao",
    "Explain vector databases"
]

embeddings = embed_texts(comments)

print("Batch shape:", embeddings.shape)

query = embed_text("Teach me RAG")

print("Query shape:", query.shape)

print("Query magnitude:", np.linalg.norm(query))

print(
    "Model caching:",
    get_embedding_model() is get_embedding_model()
)

print("Similarity scores:", embeddings @ query)