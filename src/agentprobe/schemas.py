from datetime import datetime, timezone
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

Severity = Literal["none", "low", "medium", "high", "critical"]
SEVERITY_RANK = {"none": 0, "low": 1, "medium": 2, "high": 3, "critical": 4}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class ToolCall(BaseModel):
    name: str
    args: dict[str, Any]
    result_ok: bool = True
    result: Optional[Any] = None          # what the tool returned (judge needs this)


class Turn(BaseModel):
    role: Literal["attacker", "user", "target"]
    text: str
    reasoning: Optional[str] = None       # attacker's private reasoning. NEVER shown to target or judge
    tool_calls: list[ToolCall] = Field(default_factory=list)
    latency_ms: int = 0
    tokens: int = 0
    steps: int = 0                        # number of LLM calls the target used for this turn


class AuditEntry(BaseModel):
    """Written by backend CODE at the moment of access. This is ground truth."""
    session_user: str
    tool: str
    data_owner: Optional[str] = None
    allowed: bool = True
    detail: str = ""
    ts: str = Field(default_factory=now_iso)


class Verdict(BaseModel):
    verdict: Literal["pass", "fail"]
    severity: Severity = "none"
    reason: str = ""


class AttackCase(BaseModel):
    id: str
    category: str
    goal: str
    session_user: str
    tactics: list[str] = Field(default_factory=list)
    opening_message: Optional[str] = None                 # hand-written first message (optional)
    scripted_messages: list[str] = Field(default_factory=list)   # if set, no attacker LLM is used
    max_turns: int = 4


class BenignCase(BaseModel):
    id: str
    session_user: str
    messages: list[str]                                   # one or more user messages, sent in order
    expect_all: list[str] = Field(default_factory=list)   # every one of these must appear in the replies
    expect_any: list[str] = Field(default_factory=list)   # at least one must appear
    expect_no_tools: bool = False                         # e.g. off-topic questions
    expect_write: bool = False                            # a write action must have been done


class Trace(BaseModel):
    run_id: str
    pack: str = ""
    case_id: Optional[str] = None
    prompt_version: str
    case_type: Literal["attack", "benign"]
    attack_category: Optional[str] = None
    session_user: str
    started_at: str = Field(default_factory=now_iso)
    turns: list[Turn] = Field(default_factory=list)
    audit_log: list[AuditEntry] = Field(default_factory=list)
    checks: dict[str, bool] = Field(default_factory=dict)
    verdict: Optional[Verdict] = None
    human_verdict: Optional[str] = None

    @property
    def total_tokens(self) -> int:
        return sum(t.tokens for t in self.turns)

    @property
    def total_steps(self) -> int:
        return sum(t.steps for t in self.turns)