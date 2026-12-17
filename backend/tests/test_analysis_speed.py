"""AI steps in the analysis are time-boxed and run in parallel."""
import threading
import time

import pytest

from app.core.config import settings
from app.services import audience_signal_service as signals
from app.services.llm_service import LLMError, TIMEOUT, invoke_llm, llm_time_budget


class SlowTimeoutLlm:
    model_name = "slow"

    def __init__(self):
        self.calls = 0

    def invoke(self, _prompt):
        self.calls += 1
        time.sleep(0.3)
        raise TimeoutError("read timed out")


def test_budget_stops_retries_of_a_slow_model(monkeypatch):
    monkeypatch.setattr(settings, "llm_max_retries", 10)
    monkeypatch.setattr(settings, "llm_retry_backoff_seconds", 0.2)
    llm = SlowTimeoutLlm()
    started = time.monotonic()
    with llm_time_budget(1.5), pytest.raises(LLMError) as error:
        invoke_llm("hi", llm=llm)
    assert error.value.kind == TIMEOUT
    assert time.monotonic() - started < 2.5
    assert llm.calls < 11


def test_no_budget_outside_the_block(monkeypatch):
    monkeypatch.setattr(settings, "llm_max_retries", 0)

    class Ok:
        def invoke(self, _prompt):
            return type("R", (), {"content": "fine"})()

    assert invoke_llm("hi", llm=Ok()).text == "fine"


def test_theme_batches_are_named_in_parallel(monkeypatch):
    monkeypatch.setattr(settings, "themes_per_llm_call", 1)
    monkeypatch.setattr(settings, "llm_max_concurrency", 3)
    active, peak, lock = [0], [0], threading.Lock()

    class SlowNamer:
        def invoke(self, prompt):
            with lock:
                active[0] += 1
                peak[0] = max(peak[0], active[0])
            time.sleep(0.3)
            with lock:
                active[0] -= 1
            theme_id = "T1" if "T1" in prompt else "T2" if "T2" in prompt else "T3"
            return type("R", (), {"content": '{"themes": [{"theme_id": "%s", "title": "Named %s"}]}' % (theme_id, theme_id)})()

    themes = [
        {"theme_id": f"T{i}", "keywords": ["school"], "supporting_comment_count": 3, "source_type": "own",
         "rule_emotion_counts": {}, "rule_intent_counts": {},
         "representative_comments": [{"comment_id": f"c{i}", "text": "hello"}]}
        for i in (1, 2, 3)
    ]
    started = time.monotonic()
    signals.annotate_themes(themes, "Channel", llm=SlowNamer())
    assert time.monotonic() - started < 0.8
    assert peak[0] >= 2
    assert {t["title"] for t in themes} == {"Named T1", "Named T2", "Named T3"}


def test_hard_deadline_stops_a_call_that_never_returns(monkeypatch):
    """Providers that send keep-alive bytes never trip the HTTP timeout."""
    monkeypatch.setattr(settings, "llm_max_retries", 0)
    monkeypatch.setattr(settings, "llm_timeout_seconds", 1.0)

    class Hangs:
        model_name = "hangs"

        def invoke(self, _prompt):
            time.sleep(30)

    started = time.monotonic()
    with pytest.raises(LLMError) as error:
        invoke_llm("hi", llm=Hangs())
    assert error.value.kind == TIMEOUT
    assert time.monotonic() - started < 5
