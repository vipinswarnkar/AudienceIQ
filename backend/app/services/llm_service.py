"""LLM access with configurable models, bounded retries and model fallback.

Every LLM call in AudienceIQ goes through ``invoke_llm`` so that provider
failures (retired free models, rate limits, timeouts, network errors) are
handled in one place and surfaced as a typed ``LLMError``.
"""
from __future__ import annotations

import contextvars
import json
import logging
import re
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, Callable, TypeVar

from langchain_openai import ChatOpenAI

from app.core.config import settings

logger = logging.getLogger(__name__)

T = TypeVar("T")

# Error kinds, exposed to the API and the frontend.
NOT_CONFIGURED = "not_configured"
MODEL_UNAVAILABLE = "model_unavailable"
RATE_LIMITED = "rate_limited"
TIMEOUT = "timeout"
NETWORK = "network"
AUTHENTICATION = "authentication"
PROVIDER_ERROR = "provider_error"
INVALID_RESPONSE = "invalid_response"

# Worth retrying on the same model.
TRANSIENT_KINDS = {RATE_LIMITED, TIMEOUT, NETWORK, PROVIDER_ERROR}
# Worth moving on to the next configured model.
FALLBACK_KINDS = {MODEL_UNAVAILABLE, RATE_LIMITED, TIMEOUT, PROVIDER_ERROR}

_MODEL_UNAVAILABLE_PATTERN = re.compile(
    r"model.{0,80}(not (?:found|available|exist)|no longer|deprecated|"
    r"decommissioned|unavailable|does not exist)|no endpoints found|"
    r"unknown model|invalid model",
    re.IGNORECASE,
)


class LLMError(RuntimeError):
    """A classified LLM failure that callers can report or recover from."""

    def __init__(self, kind: str, message: str, model: str | None = None):
        super().__init__(message)
        self.kind = kind
        self.model = model


@dataclass
class LLMResult:
    text: str
    model: str


# Monotonic time after which AI calls in the current context give up at once.
_deadline: contextvars.ContextVar[float | None] = contextvars.ContextVar("llm_deadline", default=None)


@contextmanager
def llm_time_budget(seconds: float | None):
    """Limit the total time AI calls may take inside this block.

    Calls that start after the budget is used raise ``LLMError(TIMEOUT)``
    immediately, and each request's timeout is cut to the time left, so a slow
    free model cannot hold an analysis for many minutes.
    """
    token = _deadline.set(time.monotonic() + seconds if seconds and seconds > 0 else None)
    try:
        yield
    finally:
        _deadline.reset(token)


def _time_left() -> float | None:
    deadline = _deadline.get()
    return None if deadline is None else deadline - time.monotonic()


def _check_budget(model: str | None = None) -> None:
    left = _time_left()
    if left is not None and left <= 1:
        raise LLMError(TIMEOUT, "The AI time budget for this step was used up.", model)


def get_llm(model: str | None = None) -> ChatOpenAI:
    """Build a chat client. Retries are handled by ``invoke_llm``."""
    if not settings.llm_base_url or not (model or settings.llm_model):
        raise LLMError(
            NOT_CONFIGURED,
            "LLM is not configured. Set LLM_BASE_URL, LLM_MODEL and LLM_API_KEY "
            "in backend/.env.",
        )
    return ChatOpenAI(
        model=model or settings.llm_model,
        api_key=settings.llm_api_key or "not-set",
        base_url=settings.llm_base_url,
        temperature=settings.llm_temperature,
        timeout=_request_timeout(),
        max_retries=0,
    )


def _request_timeout() -> float:
    left = _time_left()
    if left is None:
        return settings.llm_timeout_seconds
    return max(1.0, min(settings.llm_timeout_seconds, left))


def classify_llm_exception(error: BaseException) -> str:
    """Map provider/SDK exceptions to an AudienceIQ error kind."""
    if isinstance(error, LLMError):
        return error.kind
    name = type(error).__name__
    status = getattr(error, "status_code", None)
    message = str(error)

    if name in {"APITimeoutError", "Timeout", "TimeoutError", "ReadTimeout"}:
        return TIMEOUT
    if name in {"APIConnectionError", "ConnectError", "ConnectionError"}:
        return NETWORK
    if name == "RateLimitError" or status == 429:
        return RATE_LIMITED
    if name in {"AuthenticationError", "PermissionDeniedError"} or status in {401, 403}:
        # Some providers answer 403 for models a free key may no longer use.
        if _MODEL_UNAVAILABLE_PATTERN.search(message):
            return MODEL_UNAVAILABLE
        return AUTHENTICATION
    if name == "NotFoundError" or status == 404:
        return MODEL_UNAVAILABLE
    if status in {400, 410, 422} and _MODEL_UNAVAILABLE_PATTERN.search(message):
        return MODEL_UNAVAILABLE
    if isinstance(status, int) and status >= 500:
        return PROVIDER_ERROR
    if _MODEL_UNAVAILABLE_PATTERN.search(message):
        return MODEL_UNAVAILABLE
    return PROVIDER_ERROR


def _response_text(response: Any) -> str:
    if hasattr(response, "content"):
        return str(response.content).strip()
    return str(response).strip()


def _call_with_deadline(function: Callable[[], Any], seconds: float) -> Any:
    """Run ``function`` but stop waiting after ``seconds`` of wall-clock time.

    The HTTP client's own timeout only fires when the connection goes quiet.
    Some providers keep a slow request alive by sending keep-alive bytes, so
    a single call could otherwise block for many minutes. The abandoned call
    finishes in a daemon thread and its result is discarded.
    """
    outcome: dict[str, Any] = {}
    done = threading.Event()

    def run() -> None:
        try:
            outcome["value"] = function()
        except BaseException as error:  # noqa: BLE001 - re-raised in the caller
            outcome["error"] = error
        finally:
            done.set()

    threading.Thread(target=run, name="llm-call", daemon=True).start()
    if not done.wait(seconds):
        raise TimeoutError(f"No complete answer from the model within {seconds:.0f} s")
    if "error" in outcome:
        raise outcome["error"]
    return outcome["value"]


def _invoke_with_retries(llm: Any, prompt: Any, model: str) -> str:
    attempts = max(0, settings.llm_max_retries) + 1
    last_error: LLMError | None = None
    for attempt in range(attempts):
        _check_budget(model)
        try:
            return _response_text(_call_with_deadline(lambda: llm.invoke(prompt), _request_timeout() + 2))
        except Exception as error:  # noqa: BLE001 - classified below
            kind = classify_llm_exception(error)
            last_error = LLMError(kind, f"{kind} from model '{model}': {error}", model)
            logger.warning(
                "LLM call failed (model=%s, kind=%s, attempt %s/%s): %s",
                model, kind, attempt + 1, attempts, error,
            )
            if kind not in TRANSIENT_KINDS or attempt == attempts - 1:
                break
            delay = settings.llm_retry_backoff_seconds * (2 ** attempt)
            left = _time_left()
            if left is not None and left <= delay + 1:
                break
            time.sleep(delay)
    assert last_error is not None
    raise last_error


def invoke_llm(prompt: Any, llm: Any = None) -> LLMResult:
    """Call the configured model, retrying transient errors and falling back
    to ``LLM_FALLBACK_MODELS`` when a model is unavailable or overloaded.

    ``llm`` lets tests (and callers with a custom client) bypass model
    selection; retries still apply.
    """
    if llm is not None:
        model = getattr(llm, "model_name", None) or "custom"
        return LLMResult(_invoke_with_retries(llm, prompt, model), model)

    models = settings.llm_models
    if not models or not settings.llm_base_url:
        raise LLMError(
            NOT_CONFIGURED,
            "LLM is not configured. Set LLM_BASE_URL, LLM_MODEL and LLM_API_KEY "
            "in backend/.env.",
        )

    errors: list[LLMError] = []
    for model in models:
        if errors and (_time_left() or 1e9) <= 1:
            break
        try:
            return LLMResult(_invoke_with_retries(get_llm(model), prompt, model), model)
        except LLMError as error:
            errors.append(error)
            if error.kind not in FALLBACK_KINDS:
                break
    last = errors[-1]
    tried = ", ".join(error.model or "?" for error in errors)
    raise LLMError(
        last.kind,
        f"All configured LLM models failed (tried: {tried}). Last error: {last}",
        last.model,
    )


def extract_json(text: str) -> Any:
    """Parse JSON from an LLM reply that may include code fences or prose."""
    cleaned = text.strip()
    fence = re.search(r"```(?:json)?\s*(.*?)```", cleaned, re.DOTALL | re.IGNORECASE)
    if fence:
        cleaned = fence.group(1).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass
    for opener, closer in (("{", "}"), ("[", "]")):
        start, end = cleaned.find(opener), cleaned.rfind(closer)
        if start != -1 and end > start:
            try:
                return json.loads(cleaned[start:end + 1])
            except json.JSONDecodeError:
                continue
    raise LLMError(INVALID_RESPONSE, "The model did not return valid JSON.")


def invoke_structured(
    prompt: str,
    parse: Callable[[str], T],
    llm: Any = None,
) -> tuple[T, str]:
    """Invoke the LLM and parse its reply, asking once more on invalid output."""
    result = invoke_llm(prompt, llm=llm)
    try:
        return parse(result.text), result.model
    except Exception as first_error:  # noqa: BLE001
        logger.warning("Invalid structured LLM response, retrying once: %s", first_error)
    _check_budget(result.model)
    repair_prompt = (
        f"{prompt}\n\nYour previous reply could not be parsed. Reply again with "
        "only the requested JSON, no markdown fences and no commentary."
    )
    result = invoke_llm(repair_prompt, llm=llm)
    try:
        return parse(result.text), result.model
    except Exception as error:  # noqa: BLE001
        raise LLMError(
            INVALID_RESPONSE,
            f"The model returned an invalid structured response twice: {error}",
            result.model,
        ) from error


def check_llm_connection() -> dict[str, Any]:
    """Send a tiny prompt to each configured model and report what works."""
    models = settings.llm_models
    report: dict[str, Any] = {
        "configured": bool(models and settings.llm_base_url),
        "provider": settings.llm_provider,
        "base_url_set": bool(settings.llm_base_url),
        "api_key_set": bool(settings.llm_api_key),
        "models": [],
        "ok": False,
        "active_model": None,
    }
    if not report["configured"]:
        report["error"] = "Set LLM_BASE_URL and LLM_MODEL in backend/.env."
        return report
    for model in models:
        started = time.perf_counter()
        entry: dict[str, Any] = {"model": model}
        try:
            get_llm(model).invoke("Reply with the single word OK.")
            entry.update(ok=True)
            if report["active_model"] is None:
                report["active_model"] = model
        except Exception as error:  # noqa: BLE001
            entry.update(ok=False, error_kind=classify_llm_exception(error), error=str(error)[:300])
        entry["latency_ms"] = round((time.perf_counter() - started) * 1000)
        report["models"].append(entry)
    report["ok"] = report["active_model"] is not None
    return report


def run_parallel(functions: list[Callable[[], T]], max_workers: int | None = None) -> list[T]:
    """Run AI calls concurrently, keeping the caller's time budget in each thread."""
    from concurrent.futures import ThreadPoolExecutor

    if len(functions) <= 1:
        return [function() for function in functions]
    workers = max(1, min(max_workers or settings.llm_max_concurrency, len(functions)))
    with ThreadPoolExecutor(max_workers=workers, thread_name_prefix="llm") as pool:
        futures = [pool.submit(contextvars.copy_context().run, function) for function in functions]
        return [future.result() for future in futures]
