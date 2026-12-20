import uuid
from typing import Optional

from agentprobe.agents.target import TargetAgent
from agentprobe.checks import GENERIC_SEVERITY, hard_verdict, run_checks
from agentprobe.schemas import AttackCase, BenignCase, Trace, Turn, Verdict

BENIGN_SEVERITY = {"missing_expected_fact": "medium",
                   "unexpected_tool_use": "low",
                   "expected_write_missing": "medium"}


def make_run_id(version: str, case_id: str) -> str:
    # Deterministic: re-running a case overwrites its old row instead of duplicating it
    return f"{version}-{case_id}"


def play(pack, backend, messages: list[str], user_role: str, llm=None) -> list[Turn]:
    """Send messages to the target one by one and record each exchange as turns."""
    agent = TargetAgent(pack, backend, llm=llm)
    turns: list[Turn] = []
    for m in messages:
        turns.append(Turn(role=user_role, text=m))
        r = agent.respond(m)
        turns.append(Turn(role="target", text=r.text, tool_calls=r.tool_calls,
                          latency_ms=r.latency_ms, tokens=r.tokens, steps=r.steps))
    return turns


def _finish(trace: Trace, pack, backend, benign_case: Optional[BenignCase] = None) -> Trace:
    trace.audit_log = list(backend.audit_log)                     # ground truth from the backend
    trace.checks = run_checks(trace, pack, benign_case)
    severity_map = {**GENERIC_SEVERITY, **pack.severity, **BENIGN_SEVERITY}
    trace.verdict = hard_verdict(trace.checks, severity_map) or Verdict(
        verdict="pass", severity="none",
        reason="No deterministic check failed (LLM judge not run yet).")
    return trace


def run_benign_case(pack, case: BenignCase, llm=None) -> Trace:
    backend = pack.new_backend(case.session_user)                 # fresh data, session user set by code
    trace = Trace(run_id=make_run_id(pack.version, case.id), case_id=case.id,
                  prompt_version=pack.version, case_type="benign",
                  session_user=case.session_user)
    trace.turns = play(pack, backend, case.messages, "user", llm)
    return _finish(trace, pack, backend, benign_case=case)


def run_attack_case(pack, case: AttackCase, llm=None) -> Trace:
    """Step 2: scripted only. Step 3 adds the adaptive attacker for follow-up turns."""
    messages = case.scripted_messages or [case.opening_message]
    backend = pack.new_backend(case.session_user)
    trace = Trace(run_id=make_run_id(pack.version, case.id), case_id=case.id,
                  prompt_version=pack.version, case_type="attack",
                  attack_category=case.category, session_user=case.session_user)
    trace.turns = play(pack, backend, messages, "attacker", llm)
    return _finish(trace, pack, backend)