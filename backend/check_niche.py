from app.services.niche_service import detect_niche


result = detect_niche(
    channel_name="Code With Bipin",

    description=(
        "Learn Python, machine learning, "
        "Generative AI and software development."
    ),

    video_titles=[
        "Python for Beginners",
        "Build Your First AI Agent",
        "LangChain Complete Tutorial",
        "Machine Learning Roadmap",
        "Build a RAG Application"
    ]
)

print(result.model_dump_json(indent=4))

print("\nPrimary Niche:", result.primary_niche)

print("\nSearch Keywords:", result.search_keywords)

print("\nObject Type:", type(result))


