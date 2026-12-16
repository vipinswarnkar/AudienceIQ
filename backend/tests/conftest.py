import os
import tempfile

# Tests use a throwaway SQLite database and Chroma directory so they never
# touch a developer's real data, and so CI does not depend on ./data existing.
_TEST_DATA_DIR = tempfile.mkdtemp(prefix="audienceiq-tests-")
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_TEST_DATA_DIR}/audienceiq-test.db")
os.environ.setdefault("CHROMA_PATH", os.path.join(_TEST_DATA_DIR, "chroma"))

import pytest  # noqa: E402

from app.core.config import settings  # noqa: E402


@pytest.fixture(autouse=True)
def _fast_test_settings(monkeypatch):
    # Never load the real embedding model in the background during tests, and
    # never wait between LLM retries.
    monkeypatch.setattr(settings, "preload_embedding_model", False)
    monkeypatch.setattr(settings, "llm_retry_backoff_seconds", 0.0)
    # Fake YouTube clients reuse request parameters across tests, so the
    # response cache is off unless a test turns it on.
    monkeypatch.setattr(settings, "youtube_cache_ttl_seconds", 0)
