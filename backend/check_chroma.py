from app.database.chroma_client import get_chroma_client


client = get_chroma_client()

print("ChromaDB connected successfully")

print("Heartbeat:", client.heartbeat())

print("Collections:", client.list_collections())

print(
    "Client caching:",
    get_chroma_client() is get_chroma_client()
)