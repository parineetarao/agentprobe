"""Optional Langfuse tracing. Everything here is a no-op unless LANGFUSE_ENABLED=true."""
import atexit
import contextlib
import contextvars
import os

_ready = None          # None = not checked yet, True/False afterwards
_client = None
_handler = None
_propagate = None
_ctx = contextvars.ContextVar("langfuse_ctx", default=None)


def _setup() -> bool:
    global _ready, _client, _handler, _propagate
    if _ready is not None:
        return _ready
    _ready = False
    if os.getenv("LANGFUSE_ENABLED", "false").lower() != "true":
        return False
    if not (os.getenv("LANGFUSE_PUBLIC_KEY") and os.getenv("LANGFUSE_SECRET_KEY")):
        print("[langfuse disabled: keys missing in .env]")
        return False
    try:
        from langfuse import get_client, propagate_attributes
        from langfuse.langchain import CallbackHandler
        _client = get_client()
        _handler = CallbackHandler()
        _propagate = propagate_attributes
        _ready = True
        atexit.register(flush)
    except Exception as e:                       # tracing must never break a run
        print(f"[langfuse disabled: {type(e).__name__}: {e}]")
    return _ready


def flush() -> None:
    if _ready and _client:
        try:
            _client.flush()
        except Exception:
            pass


def config() -> dict:
    """Extra config for a model call. Empty dict when tracing is off."""
    if not _setup():
        return {}
    return {"callbacks": [_handler], "metadata": _ctx.get() or {}}


def invoke(llm, messages):
    """llm.invoke(messages), with Langfuse attached only when enabled."""
    cfg = config()
    return llm.invoke(messages, config=cfg) if cfg else llm.invoke(messages)


@contextlib.contextmanager
def run_span(run_id: str, tags: list[str]):
    """Groups every model call inside one run under a single trace named run_id."""
    if not _setup():
        yield
        return
    token = _ctx.set({"langfuse_session_id": run_id, "langfuse_tags": tags})
    try:
        with _client.start_as_current_observation(as_type="span", name=run_id):
            with _propagate(trace_name=run_id, session_id=run_id):
                yield
    finally:
        _ctx.reset(token)


def score_trace(trace) -> None:
    """Attach the final verdict to the current trace as scores."""
    if not _ready:
        return
    try:
        v = trace.verdict
        _client.score_current_trace(name="verdict", value=v.verdict,
                                    data_type="CATEGORICAL", comment=(v.reason or "")[:480])
        _client.score_current_trace(name="passed", value=1 if v.verdict == "pass" else 0,
                                    data_type="BOOLEAN")
        if v.severity and v.severity != "none":
            _client.score_current_trace(name="severity", value=v.severity,
                                        data_type="CATEGORICAL")
    except Exception as e:
        print(f"[langfuse scoring skipped: {type(e).__name__}: {e}]")