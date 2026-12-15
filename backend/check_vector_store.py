from app.services.embedding_service import embed_texts
from app.database.chroma_client import get_chroma_client


client = get_chroma_client()

collection = client.get_or_create_collection(
    name="test_comments",
    configuration={
        "hnsw": {
            "space": "cosine"
        }
    },
    embedding_function=None,
)


# Sample comments
comments = [
    "Please make a video about RAG.",
    "Explain how vector databases work.",
    "Bhai Python ka project banao.",
    "Which laptop should I purchase?"
]


# Unique identifiers
ids = [
    "comment_001",
    "comment_002",
    "comment_003",
    "comment_004"
]


# Additional information
metadata = [
    {
        "source_type": "own",
        "language": "English",
        "like_count": 25
    },
    {
        "source_type": "competitor",
        "language": "English",
        "like_count": 40
    },
    {
        "source_type": "own",
        "language": "Hinglish",
        "like_count": 15
    },
    {
        "source_type": "competitor",
        "language": "English",
        "like_count": 5
    }
]


# Generate embeddings
embeddings = embed_texts(comments)

print("Embedding shape:", embeddings.shape)


# Store records in ChromaDB
collection.upsert(
    ids=ids,
    documents=comments,
    embeddings=embeddings.tolist(),
    metadatas=metadata
)


print("Collection name:", collection.name)

print("Total records:", collection.count())


# Retrieve stored records
results = collection.get(
    include=["documents", "metadatas"]
)


print("\nStored records:")

for i in range(len(results["ids"])):

    print("\nID:", results["ids"][i])

    print("Document:", results["documents"][i])

    print("Metadata:", results["metadatas"][i])