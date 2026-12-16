# AudienceIQ

AudienceIQ is an MVP for analyzing YouTube channels, discovering competitors,
retrieving audience comments and answering audience questions using grounded
retrieval-augmented generation.

## MVP Features

- YouTube channel and competitor analysis.
- Quick, Standard, and Deep collection presets with configurable limits.
- Relevance- and time-ordered YouTube comment samples with comment-ID deduplication.
- Multilingual comment preprocessing.
- Sentence Transformer embeddings.
- Dataset-scoped ChromaDB indexes for audience comments and video metadata.
- Intent-routed RAG across comments, own and competitor video metadata, and the channel profile.
- Structured content recommendations that distinguish audience demand, preferences, content continuation, competitor inspiration, and niche-based ideas.
- Grounded answers with genuine YouTube comment and video citations.
- Conversational chat sessions stored in SQLite.
- Persistent analysis history.
- React Demo and Live workspaces.

## Architecture

```text
YouTube Data API
  -> Channel and competitor discovery
  -> Relevance/recent comment collection
  -> Comment preprocessing and video metadata preparation
  -> Cached Sentence Transformer embeddings
  -> Dataset-scoped comment and video ChromaDB collections
  -> Deterministic intent routing
  -> Metadata-scoped retrieval + stored channel profile
  -> Context construction
  -> Existing OpenAI-compatible LLM
  -> Grounded answer or labeled content recommendations

SQLite stores analysis snapshots and chat history.
React + Vite provides the frontend.
```

## Setup

### Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

### Frontend

```powershell
cd frontend
npm ci
copy .env.example .env.local
npm run dev -- --host 127.0.0.1
```

## Environment

Configure backend secrets only in `backend/.env`:

- `YOUTUBE_API_KEY`
- `LLM_API_KEY`
- `LLM_BASE_URL`
- `LLM_MODEL`
- `LLM_FALLBACK_MODELS` (optional, comma-separated, tried in order)
- `DATABASE_URL`
- `CHROMA_PATH`
- `EMBEDDING_MODEL`

The frontend uses `VITE_API_BASE_URL`; never place YouTube or LLM secrets in
frontend environment variables.

## API Overview

- `GET /health`
- `GET /health/llm` (tests each configured model)
- `POST /api/channel/validate`
- `POST /api/analyses`
- `GET /api/analyses`
- `GET /api/analyses/{analysis_id}`
- `GET /api/analyses/{analysis_id}/status` (stage, progress, failure details)
- `POST /api/analyses/{analysis_id}/retry` (re-run AI stages on stored YouTube data)
- `GET /api/analyses/{analysis_id}/competitors`
- `GET /api/analyses/{analysis_id}/comments`
- `GET /api/analyses/{analysis_id}/statistics`
- `POST /api/chat`
- `GET /api/chat/{session_id}/history`

## Testing

```powershell
cd backend
python -m pip check
python -m pytest tests/ -q

cd ../frontend
npm run lint
npm run build
```

## Known Limitations

- Analysis jobs run inside the FastAPI process and are not durable queues.
  Jobs interrupted by a restart are marked failed on startup and can be
  retried from their stored YouTube data when collection had finished.
- Language detection is heuristic.
- Retrieved comments are a relevance-ordered sample, not a complete audience survey.
- Recent and relevance-ordered comments are sampled within the selected limits; actual counts can be lower.
- Intent routing and demand/preference safeguards use lightweight deterministic rules, not a full sentiment engine.
- Numerical answers use stored analysis data; audience samples are not population-wide statistics.
- Live YouTube testing depends on API credentials and quota.

## Reliability

See [docs/milestones.md](docs/milestones.md) for the milestone log, root
causes found and test results.

- LLM calls use bounded retries, typed errors and configured fallback models.
- If niche detection fails, a labeled keyword profile is used so collection continues.
- Collected YouTube data is saved before the AI stages; failed AI stages can be retried.
- Comment collection uses bounded concurrency (`YOUTUBE_MAX_WORKERS`).
- Content-idea questions always return ideas, labeled by basis. If the model is
  unavailable, labeled template ideas are returned instead.

## Deferred Features

Semantic clustering, advanced sentiment and intent analysis, content gap engines,
opportunity scoring, content studio, advanced
planner persistence, authentication and billing are deferred to Version 2.
