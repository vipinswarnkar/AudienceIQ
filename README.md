# AudienceIQ

**Turn Audience Emotions Into Your Next Great Video.**

> Your audience is already telling you what matters. They just aren't always asking directly.

AudienceIQ reads the public comments on a YouTube channel and its closest
competitors, works out what viewers feel and care about, and turns that into
video ideas and ready-to-film briefs. Every idea says what it is based on, so a
creative suggestion is never passed off as proven audience demand.

- **Interactive demo:** `LIVE_DEMO_URL` *(placeholder: add the Vercel URL after deploying)*
- **Product walkthrough video:** `WALKTHROUGH_VIDEO_URL` *(placeholder: add once recorded)*

## The problem and the solution

Creators get thousands of comments on their own videos and their competitors'.
Most never say "please make a video on this". They share memories, quote a
character, complain about a pressure or ask how something was made. Reading
all of it by hand is slow, so content decisions end up based on guesses.

AudienceIQ collects those comments, labels the emotion and intent behind each
one, groups them into themes, and turns the themes into video ideas and briefs.
Each idea is labeled honestly: asked for, inferred from a feeling, or a
creative suggestion.

```text
Comment ──► Emotion ──► Underlying interest ──► Opportunity ──► Video idea
"This reminded me      Nostalgia   Shared school       Relatable school-   "Things Only Backbenchers
 of my school days."               memories            life comedy          Will Remember"
```

*(Illustrative example: nobody asked for this video, so it is labeled inferred interest.)*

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
copy .env.example .env.local    # keeps VITE_APP_MODE=live for the full app
npm run dev -- --host 127.0.0.1
```

`npm run dev` defaults to live mode (with a Demo/Live switch). Production
builds default to the interactive demo unless `VITE_APP_MODE=live` is set.

## Interactive demo (frontend only)

The `frontend` can be deployed on its own as a fully interactive demo. It runs
the same React pages on a bundled sample analysis and needs **no backend,
Python, YouTube or AI keys, OpenRouter, ChromaDB, SQLite or
sentence-transformers**.

### How it works

| Piece | Where | What it does |
| --- | --- | --- |
| Mode switch | `src/config/appMode.js` | `VITE_APP_MODE=demo` (default for production builds) or `live` |
| Request guard | `src/services/apiClient.js` | Refuses every backend request while the demo is showing, so nothing can call out by accident |
| Sample data | `src/demo/sampleDataset.js` | Hand-written synthetic channel, competitors, 82 comments with labels, theme and idea wording, briefs |
| Analysis builder | `src/demo/buildDemoAnalysis.js` | Derives a backend-shaped analysis: counts, distributions, themes, ranked opportunities and briefs are computed from the comments, so every number matches the evidence |
| Recorded data | `src/demo/demoAnalysis.js` | Uses `src/demo/recorded/*.json` instead when present |
| Chat | `src/demo/chatEngine.js` | Matches questions to a fixed set of answer types by keywords and composes answers from the analysis. No AI model. Every reply is labeled prerecorded, and unsupported questions get an honest "limited demo" reply |
| Browser storage | `localStorage` keys starting `audienceiq-demo-` | Chat history and planner. **Settings > Reset demo** clears them |

What the demo shows: a simulated 8-step analysis (about 7 seconds, with Skip),
Overview with Channel DNA and coverage, Audience Insights with emotion,
intent, source, theme and video filters, Content Opportunities covering all six
evidence types with filter, sort, evidence links and briefs, Competitor
Intelligence, a Comment Explorer that every evidence link resolves to, the
chat, Content Studio with copy and download as `.txt`, the Planner and History.

**The sample channel "Last Bench Diaries" and its competitors are fictional.**
Every comment and number in the synthetic dataset was written to illustrate
the product and is labeled as synthetic throughout the UI. Synthetic comments
have no YouTube links.

### Run the demo locally

```bash
cd frontend
npm ci
npm run demo:validate                 # checks every evidence reference and count
VITE_APP_MODE=demo npm run build
npm run preview                       # http://localhost:4173
```

### Deploy to Vercel

1. Import the GitHub repository in Vercel.
2. **Root Directory:** `frontend`
3. **Framework Preset:** Vite (also set in `frontend/vercel.json`)
4. **Build Command:** `npm run build` · **Output Directory:** `dist` · **Install Command:** `npm ci`
5. **Environment variable (optional):** `VITE_APP_MODE=demo` (already the default for production builds)
6. Deploy. `frontend/vercel.json` rewrites every path to `index.html`, so
   direct links such as `/app/opportunities` survive a refresh.

No backend URL or keys are needed. Never add API keys as `VITE_` variables:
they are bundled into public JavaScript.

### Add the walkthrough video

Until a video exists, the landing page shows a "coming soon" placeholder. It
never shows a fake recording.

- **Local file:** save it as `frontend/public/demo/audienceiq-demo.mp4`
  (H.264 MP4, ideally under 30 MB) and optionally a poster image, then set
  `VITE_DEMO_VIDEO_POSTER=/demo/audienceiq-demo-poster.jpg`.
- **Hosted video:** set `VITE_DEMO_VIDEO_URL` to an MP4 URL or a YouTube link.
  YouTube is embedded (privacy-enhanced) only after the visitor presses play.

The player has play/pause, seek, time, mute and fullscreen, never autoplays
with sound, and works with the keyboard.

### Replace the synthetic data with a recorded analysis

1. Run the full app and complete an analysis.
2. Import it while the backend is running:

   ```bash
   cd frontend
   npm run demo:import -- --api http://127.0.0.1:8001 --id <analysis_id>
   npm run demo:validate -- src/demo/recorded/recorded-analysis.json
   ```

   Options: `--keep-links` keeps public YouTube links (removed by default),
   `--max-comments <n>` trims comments that no theme or idea cites,
   `--anonymize-channels` replaces channel names.
3. The importer removes comment author names, author ids and links. **Read the
   file before committing it** and make sure you are comfortable publishing
   the comments it contains.
4. Rebuild. The UI switches its labels from "synthetic" to "recorded analysis".
   Delete the JSON file to return to the synthetic sample.

### Demo limitations

- It cannot analyze other channels. The analysis screen replays the saved sample.
- The chat does not use an AI model and answers only the question types it
  knows; open questions get a "limited demo" reply.
- Briefs cannot be regenerated or refined (that needs the AI backend).
- Data saved in the demo stays in one browser.
- Fonts load from Google Fonts; nothing else leaves the browser.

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

The frontend uses `VITE_APP_MODE`, `VITE_API_BASE_URL` and optional
`VITE_DEMO_VIDEO_URL`, `VITE_DEMO_VIDEO_POSTER` and `VITE_GITHUB_URL` (see
`frontend/.env.example`). Never place YouTube or LLM secrets in frontend
environment variables.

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
npm run demo:validate
npm run build

# Browser smoke test of the demo (needs Playwright installed separately)
VITE_APP_MODE=demo npm run build && npm run preview &
node scripts/smoke-demo.mjs http://localhost:4173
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
