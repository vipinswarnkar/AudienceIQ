# AudienceIQ architecture

AudienceIQ turns public YouTube comments into content opportunities a creator
can act on. It runs as one FastAPI process with SQLite and a local ChromaDB,
plus a React frontend. There are no paid services besides an AI model endpoint
of your choice (any OpenAI-compatible API, including free or local ones).

## Pipeline

```mermaid
flowchart TD
    A[Channel URL] --> B[YouTube Data API<br/>channel, uploads]
    B --> C[Niche detection<br/>AI, keyword fallback]
    C --> D[Competitor discovery<br/>search + embedding similarity]
    B --> E[Comment collection<br/>relevance + recent passes,<br/>parallel, cached]
    D --> E
    E --> F[(Checkpoint:<br/>raw data saved)]
    F --> G[Preprocessing<br/>language, spam, noise,<br/>generic vs specific praise]
    G --> H[Embeddings → ChromaDB<br/>reused across runs]
    H --> I[Channel DNA<br/>verified vs inferred]
    H --> J[Audience signals<br/>rule labels on every comment,<br/>clustered themes,<br/>AI names themes from samples]
    I --> K[Opportunity engine<br/>basis assigned by code,<br/>AI writes creative fields]
    J --> K
    K --> L[(Analysis record:<br/>DNA, signals, opportunities)]
    L --> M[Briefs<br/>versioned, refinable]
    L --> N[RAG chat<br/>intent routing, citations]
    H --> N
```

If any AI stage fails, the collected data is already saved, so
`POST /api/analyses/{id}/retry` re-runs only the AI stages.

## Where the AI is used, and where it is not

| Step | AI? | Why |
|---|---|---|
| Emotion and intent labels on every comment | No, rules | Cost stays flat with comment count; labels are reproducible and measured (see evaluation.md) |
| Grouping comments into themes | No, clustering on existing embeddings | Deterministic, no extra calls |
| Naming themes and their underlying interest | Yes, batched (8 themes per call, 5 comments per theme) | Needs language understanding; bounded cost |
| Evidence basis, counts, comment IDs on ideas | No, code | The AI must not be able to invent demand |
| Idea titles, angles, hooks | Yes | Creative work |
| Ranking | No, transparent sort | No made-up scores |
| Briefs and refinements | Yes, one call each | Creative work; evidence attached by code |

Every AI call goes through `llm_service.invoke_llm`: bounded retries, typed
errors, and only the fallback models you configure. When the model fails, the
app returns clearly labeled template output and a warning, never demo data.

## Data model (SQLite)

`analysis_records` holds one row per analysis with JSON columns:

- `channel`, `niche_analysis`, `competitors`, `recent_videos`
- `raw_comments`, `processed_comments`, `statistics` (including per-video collection reports)
- `channel_dna` – `{verified, inferred, top_performing_videos, limitations}`
- `audience_signals` – `{themes[], distributions{all,own,competitor}, method, limitations}`
- `opportunities` – `{opportunities[], has_explicit_demand, ranking_method, limitations}`
- `content_briefs` – `{O#: {current, versions[]}}`
- `stage`, `progress`, `failed_stage` for job tracking

`youtube_api_cache` stores YouTube responses with a TTL. Chat sessions are
stored in their own tables. ChromaDB holds comment and video embeddings scoped
by `dataset_id`, keyed so unchanged comments are not embedded twice.

## Evidence rules

- **Explicit audience demand** only when supporting comments are rule-labeled
  as content requests.
- **Inferred audience interest** from emotions such as nostalgia or curiosity;
  always says it is inferred.
- **Audience preference** from specific appreciation; generic praise ("nice
  video") is never evidence for a topic.
- **Content continuation** from uploads that did better than the channel's own median.
- **Competitor-inspired** from competitor themes or videos; titles too close to
  a competitor title are rejected.
- **Niche-based creative suggestion** from Channel DNA only; claims no comment support.

## Frontend

React + Vite. `WorkspaceContext` holds the selected analysis; pages call
`/api/analyses/{id}/insights` through `useInsights()`. Demo mode uses a
separate synthetic dataset and is labeled as such on every page.

## Key files

| Area | File |
|---|---|
| Orchestration | `backend/app/services/audience_analysis_service.py` |
| Jobs, API | `backend/app/api/analyses.py` |
| AI wrapper | `backend/app/services/llm_service.py` |
| Collection | `youtube_service.py`, `comment_service.py`, `database/cache_database.py` |
| Channel DNA | `channel_dna_service.py` |
| Signals and themes | `audience_signal_service.py` |
| Opportunities | `opportunity_service.py` |
| Briefs | `brief_service.py` |
| Chat | `rag_service.py` |
| UI | `frontend/src/pages/*`, `frontend/src/components/intelligence.jsx` |
