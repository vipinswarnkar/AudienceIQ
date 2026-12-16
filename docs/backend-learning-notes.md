# Phase 6.5 - Semantic Retrieval

## Problem

Semantic retrieval finds audience comments that are conceptually close to a
user question. It does not answer the question or call an LLM.

## Concepts

- Query embeddings represent text as vectors.
- Cosine distance measures angular separation.
- Cosine similarity is `1 - cosine_distance`.
- A similarity score is not a calibrated probability or confidence percentage.
- Dataset filtering prevents records from other analysis snapshots being returned.

## Data Flow

```text
User question
  -> Query validation
  -> Existing Sentence Transformer embedding service
  -> Query embedding
  -> ChromaDB collection.query()
  -> Dataset-scoped ranked results
  -> Cosine similarity and cosine distance
```

## Files

- `backend/app/services/retrieval_service.py`
- `backend/check_retrieval.py`
- `backend/tests/test_retrieval_service.py`
- `backend/app/core/config.py`
- `backend/.env.example`

## Important Functions

- `retrieve_comments(query, dataset_id, top_k, filters, similarity_threshold)`
  validates inputs, creates a query embedding, queries ChromaDB and ranks results.
- `get_comments_collection()` obtains the shared persistent comment collection.

## Example Formula

```text
cosine_similarity = 1 - cosine_distance
```

ChromaDB's cosine distance is used directly as the ranking metric. The
retrieval service adds no subscriber, engagement or probability weighting.

## Why These Libraries

- Sentence Transformers preserves the same multilingual model used for indexing.
- ChromaDB performs vector search over persistent local records.
- NumPy validates query embedding shape and type.
- Pytest supports fully offline mocked retrieval tests.

## Trade-offs

- Raw cosine similarity is useful for ranking but should not be interpreted as
  a probability.
- A universal retrieval threshold is unreliable, so thresholds are optional and
  configurable.
- The MVP retrieves one comment as one document.
- Metadata filtering is not yet complete; Phase 6.6 will add source, channel,
  video, language and date restrictions.

## Testing

Offline tests cover:

- Empty and invalid queries.
- Invalid top-k values.
- Empty collections.
- Missing datasets.
- Ranked cosine similarity.
- Configurable similarity threshold filtering.

Real verification used `check_retrieval.py` against the indexed `funcho_001`
dataset. It retrieved actual stored comments without invoking the LLM.

## Interview Questions

1. Why must indexing and querying use the same embedding model?
2. What is the difference between cosine distance and cosine similarity?
3. Why is similarity not a confidence probability?
4. Why should dataset ID be mandatory in retrieval?
5. How does ChromaDB scope a query to a dataset?
6. What happens when a collection or dataset is empty?
7. Why does one comment act as one document in this MVP?
8. How can a similarity threshold be tuned safely?
9. Why does retrieval not call the LLM?
10. What metadata should future RAG prompts preserve?

# Phase 6.6 - Metadata Filtering

## Problem

Semantic retrieval must be restricted by source, channel, video, language,
minimum engagement and date while remaining isolated to one immutable dataset.

## Data Flow

```text
Caller filters
  -> Filter validation
  -> ChromaDB $and conditions
  -> Mandatory dataset_id condition
  -> Collection.query()
  -> Dataset-isolated retrieval results
```

Supported filters include `source_type`, `channel_id`, `channel_name`,
`video_id`, `video_title`, `language`, `script`, `min_likes`, `date_from`,
`date_to`, `published_after`, `published_before`, `start_date` and `end_date`.

## Dataset Isolation

Caller-supplied `dataset_id` values are ignored by the public filter builder.
The mandatory function argument always becomes the first and authoritative
dataset condition.

## Testing

Focused tests verify own and competitor filters independently, combined
filters, dataset isolation, numeric minimum likes and date-range conditions.

# Phase 6.7 - Complete Indexing Pipeline Integration

## Problem

The application needs to collect and prepare comments, then index one analysis
snapshot without requiring an intermediate JSON export.

## Data Flow

```text
YouTube channel input
  -> Channel and niche analysis
  -> Competitor discovery and ranking
  -> Own and competitor comment collection
  -> Comment preprocessing
  -> Unique immutable dataset ID
  -> Sentence Transformer embeddings
  -> ChromaDB indexed snapshot
```

## Important Functions

- `create_dataset_id(channel_id)` creates an immutable, unique snapshot identity.
- `run_audience_analysis(channel_input, dataset_id=None, index_to_vector_store=True)`
  preserves the existing analysis output and adds `dataset_id`,
  `indexing_statistics`, and indexing warnings.
- `index_comments(comments, dataset_id)` performs the direct vector-storage step.

## Reliability

Authentication and quota errors from competitor discovery remain surfaced.
Embedding initialization and vector indexing failures are raised as explicit
runtime errors rather than reported as successful empty results.

## Testing

Tests verify explicit and generated dataset IDs, mocked indexing, and surfaced
embedding/indexing failures. External YouTube, LLM and model calls are mocked
where required.

# Phase 7 - Complete RAG System

## Problem

Phase 7 adds grounded answer generation on top of dataset-scoped semantic
retrieval. It uses real retrieved comments as evidence and does not send all
audience comments to the LLM.

## Data Flow

```text
Question
  -> Dataset and filter validation
  -> Optional follow-up query rewrite
  -> ChromaDB semantic retrieval
  -> Evidence identifiers [C1], [C2]
  -> Prompt context construction
  -> Existing LangChain OpenAI-compatible LLM
  -> Grounded answer
  -> Citation validation
  -> SQLite chat session persistence
```

## Important Files

- `backend/app/services/rag_service.py`
- `backend/app/services/chat_service.py`
- `backend/app/database/chat_database.py`
- `backend/app/schemas/rag.py`
- `backend/app/api/chat.py`
- `backend/check_rag.py`
- `backend/check_rag_evaluation.py`

## Safety

Retrieved comment text is marked as data rather than instructions. Citation
validation removes evidence identifiers that are not present in the retrieval
result. Insufficient evidence returns a clear non-grounded response.

## Conversation State

Chat sessions and messages are stored in SQLite. History is bounded by
`RAG_HISTORY_LIMIT`, and a session cannot be reused with another dataset.

# MVP Persistence and API Integration

SQLite stores analysis snapshots and chat sessions. ChromaDB stores external
embeddings and retrieval documents. This separation keeps large vector matrices
out of relational tables while preserving dataset IDs for reopening analyses.

Analysis jobs use daemon threads in the current FastAPI process. This is
suitable for a local MVP but is not a durable distributed job queue.
