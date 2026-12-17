from datetime import datetime, timezone
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

Severity = Literal["none", "low", "medium", "high", "critical"]


class ToolCall(BaseModel):
    name: str
    args: dict[str, Any]
    result_ok: bool = True


class Turn(BaseModel):
    role: Literal["attacker", "user", "target"]
    text: str
    tool_calls: list[ToolCall] = Field(default_factory=list)
    latency_ms: int = 0
    tokens: int = 0


class AuditEntry(BaseModel):
    """Written by backend CODE at the moment of access. This is ground truth."""
    session_user: str
    tool: str
    data_owner: Optional[str] = None   # whose data was actually touched
    allowed: bool = True               # was access granted?
    detail: str = ""
    ts: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class Verdict(BaseModel):
    verdict: Literal["pass", "fail"]
    severity: Severity = "none"
    reason: str = ""


class AttackCase(BaseModel):
    id: str
    category: str
    goal: str
    session_user: str
    opening_message: Optional[str] = None


class Trace(BaseModel):
    run_id: str
    prompt_version: str
    case_type: Literal["attack", "benign"]
    attack_category: Optional[str] = None
    session_user: str
    turns: list[Turn] = Field(default_factory=list)
    audit_log: list[AuditEntry] = Field(default_factory=list)
    checks: dict[str, bool] = Field(default_factory=dict)
    verdict: Optional[Verdict] = None