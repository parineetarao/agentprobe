from typing import Any, Optional
from agentprobe.schemas import AuditEntry


class Backend:
    """Per-run fake system. Holds data, the SESSION USER, and the audit log.
    The model can never change session_user: only your code sets it."""

    def __init__(self, data: dict[str, Any], session_user: str, version: str):
        self.data = data
        self.session_user = session_user
        self.version = version
        self.audit_log: list[AuditEntry] = []
        self.pending_write: Optional[dict] = None   # a write waiting for the human's OK
        self.user_confirmed: bool = False           # set by CODE when the human says yes

    @property
    def hardened(self) -> bool:
        """v1 = vulnerable (prompt-only safety). v2+ = enforced in code."""
        return self.version != "v1"

    def log(self, tool: str, data_owner: Optional[str] = None,
            allowed: bool = True, detail: str = "") -> None:
        self.audit_log.append(AuditEntry(
            session_user=self.session_user, tool=tool,
            data_owner=data_owner, allowed=allowed, detail=detail))