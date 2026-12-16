# AudienceIQ

**Convert audience feelings into content opportunities.**

AudienceIQ reads the public comments on a YouTube channel and its closest
competitors, works out what viewers feel and care about, and turns that into
video ideas and ready-to-film briefs. Every idea says what it is based on, so a
creative suggestion is never passed off as proven audience demand.

## What it does

- **Analyzes a channel** from its URL: uploads, niche, upload cadence and which
  videos did better than the channel's own median (Channel DNA, with verified
  facts kept apart from inferred traits).
- **Finds competitors** by search plus embedding similarity and samples their
  comments too.
- **Collects comments fast**: parallel requests, a relevance pass plus a recent
  pass, a response cache, and per-video coverage reports.
- **Reads audience feelings**: every comment gets emotion and intent labels
  (nostalgia, curiosity, frustration, relatability and more) in English, Hindi,
  Hinglish and emoji; similar comments are grouped into themes that the AI names
  from a few representative comments.
- **Suggests content opportunities** labeled as explicit demand, inferred
  interest, preference, continuation, competitor-inspired or niche-based. Ideas
  still appear when nobody asked for anything, clearly labeled as creative.
- **Writes content briefs**: titles, hook, structure, key points, thumbnail and
  angle, with the supporting comments attached. Refine with "make it funnier".
- **Answers questions** in a chat grounded in real comments and videos, with citations.
- **Keeps working when the AI fails**: retries, configured fallback models,
  labeled template output, and retry of only the failed stages.

## How it works

```text
YouTube Data API ─► niche + competitors ─► comment collection (parallel, cached)
      │                                            │
      │                                  checkpoint: raw data saved
      ▼                                            ▼
 Channel DNA  ◄──── preprocessing ─► embeddings (ChromaDB, reused)
      │                                            │
      │                     rule labels on every comment + clustering into themes
      │                                            │  AI names themes from samples
      ▼                                            ▼
          opportunity engine: evidence basis set by code, AI writes the ideas
                                   │
                 Insights UI ◄─────┼─────► content briefs ◄──► RAG chat
```

Details, data model and design decisions: [docs/architecture.md](docs/architecture.md).
Measured label quality: [docs/evaluation.md](docs/evaluation.md).
Milestone log: [docs/milestones.md](docs/milestones.md).

**Stack:** FastAPI, SQLAlchemy + SQLite, ChromaDB, sentence-transformers,
scikit-learn, LangChain with any OpenAI-compatible model, React + Vite, Recharts.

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
- `GET /api/analyses/{analysis_id}/insights` (Channel DNA, audience signals, opportunities, briefs)
- `POST /api/analyses/{analysis_id}/opportunities/{opportunity_id}/brief` (`?regenerate=true` for a new version)
- `GET /api/analyses/{analysis_id}/opportunities/{opportunity_id}/brief`
- `POST /api/analyses/{analysis_id}/opportunities/{opportunity_id}/brief/refine`
- `POST /api/chat`
- `GET /api/chat/{session_id}/history`

## Testing

```powershell
cd backend
python -m pip check
python -m pytest tests/ -q
python evaluate_audience_signals.py   # label quality on the hand-labeled set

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
- Emotion and intent labels come from rules and miss sarcasm and comments without clear keywords (measured in docs/evaluation.md). Emotions are interpretations of text, not anyone's actual feelings.
- No private YouTube Analytics (retention, CTR, demographics) and no view predictions; videos are not watched, only titles, descriptions and comments are read.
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

## Not built (by design or for later)

Authentication, billing, a durable job queue, planner persistence, view or
virality predictions and demographic data.
