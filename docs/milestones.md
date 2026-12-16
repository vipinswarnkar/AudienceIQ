# AudienceIQ Milestone Progress

Each milestone is developed on a feature branch, tested, and reviewed before
the next one starts.

| Milestone | Status |
|---|---|
| 1. Application reliability | Completed (merged in PR #1) |
| 2. Reliable and meaningful data collection | Completed (merged in PR #2) |
| 3. Channel DNA | Completed, in review (PR #3) |
| 4. Audience emotion and signal intelligence | Completed, in review (PR #3) |
| 5. Emotion-to-content opportunity engine | Completed, in review (PR #3) |
| 6. RAG assistant upgrade | Completed, in review (PR #3) |
| 7. Product-focused frontend | Completed, in review (PR #3) |
| 8. Content brief generator | Completed, in review (PR #3) |
| 9. Testing and evaluation | Completed, in review (PR #3) |
| 10. Documentation and final delivery | Completed, in review (PR #3) |

Milestones 3 to 10 were built together on `milestones-3-10-intelligence`,
one commit per milestone, at the owner's request.

## Milestones 3–10: from comments to content opportunities

Product goal: convert audience feelings into content opportunities, while
never presenting a creative idea as proven demand.

### Milestone 3: Channel DNA (`channel_dna_service.py`)
- Splits **verified** facts (public counts, cadence, performance relative to the
  channel's own median) from **inferred** traits (niche, style, language, audience
  hypotheses). Recurring topics, formats and series come from deterministic rules
  on titles, descriptions and durations; one optional AI call adds style and
  audience hypotheses and is labeled with the model that produced it.
- "Above typical" means at least 1.5x the median views of the analyzed uploads,
  never a comparison with YouTube as a whole.
- Stored on the analysis as `channel_dna`. Tests: `test_channel_dna_milestone3.py`.

### Milestone 4: Audience emotion and signal intelligence (`audience_signal_service.py`)
- Every usable comment gets rule-based emotion and intent labels from a
  multilingual lexicon (English, Hindi, Hinglish, emoji). Twelve emotions,
  thirteen intents. Distributions are reported for all, own and competitor
  comments with the denominator.
- Comments are grouped into themes with agglomerative clustering on the
  embeddings already stored in Chroma (re-embedded only if missing; rule-based
  grouping if no model is available).
- The AI names themes from up to five representative comments each, in batches
  of eight themes per call, so cost does not grow with comment count.
- Each theme keeps its supporting comment IDs, video IDs, own/competitor split,
  cohesion and representative comments. Tests: `test_audience_signals_milestone4.py`.

### Milestone 5: Emotion-to-content opportunity engine (`opportunity_service.py`)
- Evidence basis is assigned **by code from the evidence**, never by the AI:
  explicit audience demand, inferred audience interest, audience preference,
  content continuation, competitor-inspired, niche-based creative suggestion.
  Generic praise is not evidence for any topic.
- The AI writes only creative fields (title, angle, hook). Counts, IDs and the
  basis are filled in by code. Titles too close to a competitor title are
  replaced; ideas too close to an existing upload are kept but ranked last.
- Ranking is transparent and stored with each idea. No virality scores or view
  predictions. Template ideas are used if the model fails, and say so.
- Tests: `test_opportunities_milestone5.py`.

### Milestone 6: RAG assistant upgrade (`rag_service.py`)
- New `audience_insight` intent for questions about feelings and interests.
- Channel DNA, theme summaries and stored opportunities are added to the
  assistant's context; representative theme comments become citable evidence.
- Emotion questions are answered from stored distributions with denominators.
- New `inferred_interest` recommendation basis, which must cite a specific comment.
- If the model fails, stored opportunities are returned before generic templates.
- Tests: `test_rag_upgrade_milestone6.py`.

### Milestone 7: Product-focused frontend
- Overview: coverage, Channel DNA, strongest emotions, top ideas, limitations.
- Audience Insights: emotion and intent distributions with denominators and
  own/competitor filter, theme cards with representative comments and links.
- Content Opportunities: evidence-labeled cards, supporting comments, source
  videos, Generate brief, Regenerate and Refine.
- Competitors: shared themes and competitor-only themes for differentiation.
- Chat: new suggested questions and brief display. Demo mode stays labeled as synthetic.
- Checked with a seeded local analysis and screenshots; no console errors.

### Milestone 8: Content brief generator (`brief_service.py`)
- One AI call per brief: three titles, concept, audience hypothesis, emotional
  connection, hook, structure, key points, thumbnail concept, differentiation.
- Supporting evidence is attached by code. Briefs are versioned; "Make the O2
  brief funnier" in chat or the Refine box creates a new version.
- Template brief if the model fails, labeled as such.
- Endpoints: `GET /api/analyses/{id}/insights`,
  `POST|GET /api/analyses/{id}/opportunities/{opp}/brief`,
  `POST /api/analyses/{id}/opportunities/{opp}/brief/refine`.
- Tests: `test_content_brief_milestone8.py`.

### Milestone 9: Testing and evaluation
- 60 hand-written, hand-labeled comments and `evaluate_audience_signals.py`.
- Measured: emotions macro-F1 **0.83**, intents macro-F1 **0.76**; every
  opportunity cites real comment IDs with matching counts.
- Error analysis and what is not measured yet: [evaluation.md](evaluation.md).
- CI guard: `test_evaluation_milestone9.py`.

### Milestone 10: Documentation
- README rewritten around the product; [architecture.md](architecture.md) with
  the pipeline diagram, data model and design decisions; [interview-notes.md](interview-notes.md).

### Test results
- Backend: 213 passed locally, 1 deselected (`test_phase4.py::test_combined_comment_deduplication`
  downloads the embedding model from Hugging Face, which this sandbox cannot
  reach; it runs in GitHub Actions).
- Frontend: `npm run build` succeeds; `npm run lint` has 0 errors and the same
  10 warnings as before, all in files these milestones did not change.

### Remaining limitations
- No real-channel run yet (no YouTube or AI credentials in the build sandbox).
  The first real analysis is the most important next check.
- Rule-based labels miss sarcasm and keyword-free comments (see evaluation.md).
- Analyses created before this version have no themes or opportunities until
  they are retried or re-run.
- The three-way recommendation comparison is designed but not run.

### Files added or changed
Backend: `app/services/channel_dna_service.py`, `audience_signal_service.py`,
`opportunity_service.py`, `brief_service.py` (new); `audience_analysis_service.py`,
`rag_service.py`, `api/analyses.py`, `schemas/analysis.py`, `schemas/rag.py`,
`database/analysis_database.py`, `core/config.py`; `evaluate_audience_signals.py`;
tests for each milestone and `tests/evaluation/audience_signals_eval.json`.

Frontend: `components/intelligence.jsx`, `components/intelligenceData.js` (new);
`pages/OverviewPage.jsx`, `AudienceInsightsPage.jsx`, `OpportunitiesPage.jsx`,
`CompetitorsPage.jsx`, `ChatPage.jsx`; `services/analysisApi.js`; `index.css`.

Docs: `README.md`, `docs/architecture.md`, `docs/evaluation.md`,
`docs/interview-notes.md`, `docs/milestones.md`; `backend/.env.example`.

## Milestone 2: Reliable and meaningful data collection

Branch: `milestone-2-data-collection`

### Root causes found

| Symptom | Root cause |
|---|---|
| Fewer comments than requested | The sampler fetched relevance-ordered comments first, then the newest comments. The newest comments are often the same ones, so many recent results were duplicates and the sample came out short even when the video had more comments. |
| Wasted quota | `maxResults` was set to the number still needed. Quota is charged per request, not per item, so small pages cost the same and needed more requests. |
| No record of what was collected | Only totals were stored. There was no record of what was requested per video, which videos had comments disabled, or why a video came up short. |
| Emoji reactions discarded | Emoji-only comments ("😂😂", "❤️") were marked as noise. |
| English labeled as Hinglish | "please", "plz" and "me" were in the Hinglish word list and checked before English, so "Please make part 2" was labeled Hinglish. Common English praise was labeled "unknown". |
| Genuine viewers flagged as spam | "I will subscribe to your channel, please make part 2" matched the self-promotion rule. |
| Generic praise treated as a preference | Any comment with "nice" or "great" could support an "audience preference" idea, including "Nice video bro". |
| Re-analysis repeats everything | Every run re-downloaded every API page and re-embedded every comment. |

### Changes

**Sampling** (`youtube_service.get_video_comments_with_report`)
- Three passes share one page budget: relevance, then newest, then relevance again if recent comments ran out or were duplicates.
- Every request asks for a full page of 100 comments. `MAX_COMMENT_PAGES_PER_VIDEO` (default 6) caps quota per video.
- Each comment records its `sampling_strategy` (relevance or time). Top-level comments only.
- A per-video report records what was requested and collected, the count per strategy, duplicates skipped, pages fetched, pages from cache, status (ok, comments_disabled, unavailable or error) and the stop reason (limit reached, all available collected, page budget reached or disabled).

**Collection statistics** (`audience_analysis_service.build_collection_statistics`, `add_preprocessing_coverage`)
- Stored in `statistics.collection` and returned by `/api/analyses/{id}/statistics`. Includes:
  - the sampling strategy description and limits
  - requested, collected, unique, eligible and skipped comments, with a breakdown of skips
  - own and competitor counts, and comments per strategy
  - duplicates within and across videos
  - videos with disabled comments, unavailable or failed videos, and videos below the limit (with reasons)
  - API pages fetched and from cache, reused embeddings, the per-video reports, warnings, and a sample note saying the data does not represent the whole audience
- All counts are computed from collected records.

**Preprocessing** (`preprocessing_service.py`, `schemas/comment.py`)
- Emoji-only comments are kept as reactions. They are no longer noise, and are only left out of text embeddings (`EXCLUDE_EMOJI_ONLY_FROM_EMBEDDINGS`).
- Language detection scores tokens: Hinglish needs real romanized-Hindi words, and the English and Hinglish word lists are larger. Hindi text is preserved exactly.
- New `praise_type` field: `generic_praise` ("Nice video bro", "bahut badhiya") or `specific_appreciation` ("Great editing", "Kamaal ka editing"). `praise_distribution` is reported in the statistics.
- The subscription-spam rule only flags self-promotion ("my channel", "sub4sub").
- Short and emotional comments ("Part 2?", "W", "Same 😭", "This reminded me of my school days") stay eligible.

**Reuse**
- YouTube API cache: `commentThreads` pages are cached in SQLite (`youtube_api_cache` table) for `YOUTUBE_CACHE_TTL_SECONDS` (default 6 hours). Cache errors fall back to the live API.
- Embedding reuse: each comment record stores an `embedding_key` (model + exact text). Re-indexing copies vectors already in Chroma and embeds only new text. The count is reported as `reused_embeddings`.

**RAG**
- `praise_type` is stored in the Chroma metadata. Generic praise can no longer support an `audience_preference` idea.

**Frontend**
- New `CollectionCoverage` panel on the Analyze page. It shows requested, collected, unique and eligible counts, skip reasons, cache and embedding reuse, the sample note, and an expandable list of videos with disabled comments, failures or fewer comments than requested.

### Test results

- Backend: 155 tests. 154 passed locally (33 are new in `tests/test_data_collection_milestone2.py`). The one Hugging Face test can't download its model here; it passed in GitHub Actions for Milestone 1 and needs to pass again.
- Frontend: `npm run build` succeeds. `npm run lint` reports 0 errors and the same 10 warnings in files this milestone did not change.

### Remaining limitations

- Replies are not collected; only top-level comments.
- Language detection is still a word-list heuristic, and praise classification is rule-based. Milestone 4 adds LLM-based signal extraction.
- The API cache covers comment pages only. Channel and video metadata are always fetched live, so new uploads appear.
- No real-channel smoke test: no YouTube credentials were available in development.

### Files modified

Backend: `app/core/config.py`, `app/database/cache_database.py` (new), `app/services/youtube_service.py`, `app/services/comment_service.py`, `app/services/competitor_service.py`, `app/services/audience_analysis_service.py`, `app/services/preprocessing_service.py`, `app/services/vector_store_service.py`, `app/services/rag_service.py`, `app/schemas/comment.py`, `app/api/analyses.py`, `.env.example`, `tests/conftest.py`, `tests/test_data_collection_milestone2.py` (new), `tests/test_reliability_milestone1.py`, `tests/test_youtube_comment_collection.py`.

Frontend: `src/components/CollectionCoverage.jsx` (new), `src/pages/AnalyzePage.jsx`, `src/index.css`.

## Milestone 1: Application reliability

Branch: `milestone-1-reliability`

### Root causes found

| Symptom | Root cause |
|---|---|
| The assistant gives no ideas when comments contain no requests | `route_query_intent` checked for statistics first, and that check matched any question containing "comments", "views" or "likes". "Suggest video ideas based on my comments" was answered with comment counts. "What do my viewers want next?" went to evidence-only mode, which replies "no requests found". |
| Ideas sometimes disappear even when the model answers | Recommendations were parsed with `json.loads` on the raw reply. Replies wrapped in markdown code fences failed to parse silently, and the raw JSON was shown instead. |
| Free model returns 404 "no longer available" | The model was read from one setting with no fallback. LangChain retried the 404 twice and the error ended the whole analysis, because niche detection runs before comment collection. |
| Analysis takes too long | Comments were fetched one video at a time (about 25 videos and 50+ requests run back to back). Recent uploads for up to 15 competitor candidates were also fetched one at a time. The embedding model loaded only when indexing started. |
| Collected data lost on failure | Results were saved only after every stage succeeded. If embedding or the LLM failed, all YouTube data (and quota) was lost. A job that finished after the timeout fired was also thrown away. |
| Progress is not meaningful | Only a text message was stored, updated three times per run. |
| Duplicate jobs | Every "Start analysis" click created a new background job, even for a channel that was already running. |
| Jobs stuck as "running" after restart | Threads die with the process, but the records stayed `running` until the 15-minute timeout. |
| Frontend cannot reach backend by default | README and `.env.example` use port 8001, but `apiClient.js` and the Vite proxy defaulted to 8000. |
| Standard preset sends wrong limits | The Analyze page started with 3 competitor videos while the Standard preset is 5. |
| History is slow and loses entries | The list endpoint loaded every comment of every analysis to count rows, and returned all comments for 20 analyses. `history.slice(20)` dropped the newest 20 entries instead of keeping them. |
| Comment quality filter shows wrong counts | The "eligible/noise/spam" filter ran in the browser on a single 10-item page. |
| CI failing on `main` | Tests opened `./data/audienceiq.db`, which does not exist on a clean checkout. |

### Changes

**LLM layer** (`app/services/llm_service.py`, `app/core/config.py`)
- Any OpenAI-compatible provider via `LLM_BASE_URL`, `LLM_MODEL` and `LLM_API_KEY`. No model id is hardcoded.
- `LLM_FALLBACK_MODELS` sets which models are tried, in order, when a model is retired (404 or "no longer available"), rate limited, timing out or erroring. Only listed models are ever used, so nothing switches to a paid model unless you configure it.
- Errors are classified as `model_unavailable`, `rate_limited`, `timeout`, `network`, `authentication`, `provider_error`, `invalid_response` or `not_configured`. Bounded retries (`LLM_MAX_RETRIES`) with exponential backoff, for transient errors only.
- Structured output: JSON is extracted from fenced or chatty replies, and an invalid reply gets one repair retry.
- `GET /health/llm` and `python check_llm_connection.py` test every configured model and report latency and error kind.

**Pipeline** (`audience_analysis_service.py`, `channel_analysis_service.py`, `niche_service.py`)
- If niche detection fails, a keyword-based niche from video titles is used instead (labeled `source: heuristic_fallback`), so collection and competitor discovery still run.
- The pipeline is split into `collect_audience_data` (uses YouTube quota) and `process_collected_data` (no quota). Collected data is checkpointed to SQLite before preprocessing and indexing.
- `POST /api/analyses/{id}/retry` re-runs only the AI stages (niche detection, preprocessing, indexing) from stored data.
- Stage-level progress (`stage`, `progress` 0-100, `failed_stage`, `error_message`, `retryable`) is stored and returned by the status endpoint. Comment collection reports progress per video.
- The embedding model loads in a background thread while YouTube requests run.

**Performance** (`comment_service.py`, `competitor_service.py`, `youtube_service.py`)
- Comments are fetched with bounded concurrency (`YOUTUBE_MAX_WORKERS`, default 8). Results merge in video order, so output stays deterministic. A quota error cancels the remaining work; other per-video errors become warnings.
- Competitor uploads and competitor comments are fetched concurrently.
- YouTube clients are cached per thread instead of rebuilt for every request.
- Simulated benchmark (25 videos, 0.8 s of mocked API latency each): 20.0 s sequential vs 3.2 s with 8 workers. This is a synthetic measurement; real timing depends on network and quota and has not been measured yet.

**Jobs and API** (`app/api/analyses.py`, `app/main.py`, `analysis_database.py`)
- Duplicate prevention: starting an analysis for a channel that is already pending or running returns the existing job (`reused_existing_job: true`). Handles and URLs are normalized, and the check runs under a lock.
- On startup, jobs left running by a previous process are marked failed. They are retryable when collected data was checkpointed.
- A job that finishes after the heartbeat timeout fired keeps its results instead of discarding them.
- The heartbeat timeout message names the last stage.
- History list uses `COUNT(*)`, defers comment columns and omits comment payloads.
- The comments endpoint supports `quality=eligible|noise|spam`.
- CORS origins are configurable (`CORS_ORIGINS`).
- New columns are added to existing SQLite databases automatically.

**RAG** (`rag_service.py`, `schemas/rag.py`)
- Intent routing checks for idea requests first. "What should I create next?", "Suggest video ideas based on my comments" and "Give me ideas that would get more views" now produce ideas. "What has my audience requested?" still requires real request evidence.
- Recommendation fallback chain: explicit request, then preference, then continuation of your uploads, then competitor-inspired, then niche-based creative idea. An idea claiming a demand or preference basis without a cited supporting comment is relabeled, not dropped.
- If the model is unavailable or returns nothing usable, deterministic template ideas are built from the channel's uploads, a competitor topic and niche keywords. They are labeled `generated_by: "template"` and the response `status` is `degraded`.
- The answer states when no explicit requests were found and that creative suggestions are not proven demand.

**Frontend**
- API base URL and Vite proxy now default to `http://127.0.0.1:8001`, matching the backend docs.
- Analyze page: progress bar, stage chips, tolerance for brief polling failures, the real error message, and a "Retry failed stages" button for retryable jobs.
- Standard preset sends 5 videos per competitor.
- Chat shows readable basis labels, a "Template idea" badge, and response warnings.
- Comment explorer quality filter runs on the server.
- History keeps the newest 20 entries.

**Tests and CI**
- `tests/conftest.py` gives tests a temporary SQLite database and Chroma directory. This fixes the CI failure on `main` and keeps tests away from real data.
- `tests/test_reliability_milestone1.py` adds 41 tests covering error classification, bounded retries, model fallback, no fallback on auth errors, fenced JSON, repair retry, the LLM health endpoint, keyword niche fallback, intent routing, relabeling unsupported demand, template ideas during an LLM outage, parallel collection order, quota abort, partial video failure, checkpointing, failure-then-retry, rejected retries, duplicate and concurrent duplicate jobs, restart recovery, history payload size and the server-side quality filter.

### Test results

- Backend: 122 tests. 121 passed locally. The remaining test (`test_phase4.py::test_combined_comment_deduplication`) loads the real embedding model from Hugging Face, which this development sandbox cannot reach. It needs to pass in GitHub Actions.
- Frontend: `npm run build` succeeds. `npm run lint` reports 0 errors and 10 warnings, all in files this milestone did not change.

### Remaining limitations

- No real-channel smoke test has been run: no YouTube or LLM credentials were available.
- Jobs still run as threads in the API process. Restart recovery and retry make this safe for an MVP, but it is not a durable queue.
- Per-video collection statistics (requested vs collected, disabled comments) are part of Milestone 2.
- The comments endpoint still loads the analysis's comment JSON and filters it in Python. A dedicated comments table is planned for Milestone 2.

### Files modified

Backend: `app/api/analyses.py`, `app/core/config.py`, `app/database/analysis_database.py`, `app/main.py`, `app/schemas/analysis.py`, `app/schemas/rag.py`, `app/services/audience_analysis_service.py`, `app/services/channel_analysis_service.py`, `app/services/comment_service.py`, `app/services/competitor_service.py`, `app/services/llm_service.py`, `app/services/niche_service.py`, `app/services/rag_service.py`, `app/services/youtube_service.py`, `check_llm_connection.py`, `.env.example`, `tests/conftest.py`, `tests/test_reliability_milestone1.py`, `tests/test_audience_pipeline_indexing.py`, `tests/test_phase4.py`.

Frontend: `vite.config.js`, `src/services/apiClient.js`, `src/services/analysisApi.js`, `src/pages/AnalyzePage.jsx`, `src/pages/ChatPage.jsx`, `src/pages/CommentExplorerPage.jsx`, `src/context/WorkspaceContext.jsx`, `src/index.css`.

Docs: `README.md`, `docs/milestones.md`.
