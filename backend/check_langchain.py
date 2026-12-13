from app.services.llm_service import get_llm

llm = get_llm()

response = llm.invoke(
    "Explain Retrieval Augmented Generation in 3 sentences."
)

print(response.content)