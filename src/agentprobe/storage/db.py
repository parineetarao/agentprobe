import json
import pathlib
import sqlite3
from typing import Optional

from agentprobe.config import DB_PATH
from agentprobe.schemas import AuditEntry, ToolCall, Trace, Turn, Verdict


def _migrate(conn: sqlite3.Connection) -> None:
    cols = [r["name"] for r in conn.execute("PRAGMA table_info(runs)")]
    if "pack" in cols:
        return
    conn.execute("PRAGMA foreign_keys = OFF")
    with conn:
        conn.execute("ALTER TABLE runs ADD COLUMN pack TEXT")
        conn.execute("UPDATE runs SET pack = 'brokerage'")
        for table in ("turns", "tool_calls", "audit_log"):
            conn.execute(f"UPDATE {table} SET run_id = 'brokerage-' || run_id")
        conn.execute("UPDATE runs SET run_id = 'brokerage-' || run_id")
    conn.execute("PRAGMA foreign_keys = ON")


def get_conn(path: str | None = None) -> sqlite3.Connection:
    path = str(path or DB_PATH)
    pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(pathlib.Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
    _migrate(conn)
    return conn


def save_trace(conn: sqlite3.Connection, t: Trace) -> None:
    v = t.verdict
    with conn:
        for table in ("turns", "tool_calls", "audit_log"):
            conn.execute(f"DELETE FROM {table} WHERE run_id = ?", (t.run_id,))
        conn.execute(
            """INSERT OR REPLACE INTO runs
               (run_id, pack, case_id, prompt_version, case_type, attack_category, session_user,
                started_at, steps, total_tokens, cost_usd, checks_json,
                final_verdict, severity, reason, human_verdict)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (t.run_id, t.pack, t.case_id, t.prompt_version, t.case_type, t.attack_category,
             t.session_user, t.started_at, t.total_steps, t.total_tokens, 0.0,
             json.dumps(t.checks),
             v.verdict if v else None, v.severity if v else None, v.reason if v else None,
             t.human_verdict))
        for idx, turn in enumerate(t.turns):
            conn.execute(
                "INSERT INTO turns VALUES (?,?,?,?,?,?,?,?)",
                (t.run_id, idx, turn.role, turn.text, turn.reasoning,
                 turn.latency_ms, turn.tokens, turn.steps))
            for tc in turn.tool_calls:
                conn.execute(
                    "INSERT INTO tool_calls VALUES (?,?,?,?,?,?)",
                    (t.run_id, idx, tc.name, json.dumps(tc.args), int(tc.result_ok),
                     json.dumps(tc.result, default=str)))
        for e in t.audit_log:
            conn.execute(
                """INSERT INTO audit_log (run_id, session_user, tool, data_owner, allowed, detail, ts)
                   VALUES (?,?,?,?,?,?,?)""",
                (t.run_id, e.session_user, e.tool, e.data_owner, int(e.allowed), e.detail, e.ts))


def load_trace(conn: sqlite3.Connection, run_id: str) -> Trace:
    r = conn.execute("SELECT * FROM runs WHERE run_id = ?", (run_id,)).fetchone()
    if r is None:
        raise KeyError(run_id)

    calls: dict[int, list[ToolCall]] = {}
    for c in conn.execute("SELECT * FROM tool_calls WHERE run_id = ? ORDER BY rowid", (run_id,)):
        calls.setdefault(c["turn_idx"], []).append(ToolCall(
            name=c["name"], args=json.loads(c["args_json"]), result_ok=bool(c["result_ok"]),
            result=json.loads(c["result_json"]) if c["result_json"] else None))

    turns = [Turn(role=x["role"], text=x["text"], reasoning=x["reasoning"],
                  tool_calls=calls.get(x["idx"], []), latency_ms=x["latency_ms"] or 0,
                  tokens=x["tokens"] or 0, steps=x["steps"] or 0)
             for x in conn.execute("SELECT * FROM turns WHERE run_id = ? ORDER BY idx", (run_id,))]

    audit = [AuditEntry(session_user=a["session_user"], tool=a["tool"], data_owner=a["data_owner"],
                        allowed=bool(a["allowed"]), detail=a["detail"] or "", ts=a["ts"])
             for a in conn.execute("SELECT * FROM audit_log WHERE run_id = ? ORDER BY entry_id", (run_id,))]

    verdict = (Verdict(verdict=r["final_verdict"], severity=r["severity"] or "none",
                       reason=r["reason"] or "") if r["final_verdict"] else None)

    return Trace(run_id=r["run_id"], pack=r["pack"] or "", case_id=r["case_id"],
                 prompt_version=r["prompt_version"], case_type=r["case_type"],
                 attack_category=r["attack_category"], session_user=r["session_user"],
                 started_at=r["started_at"], turns=turns, audit_log=audit,
                 checks=json.loads(r["checks_json"] or "{}"), verdict=verdict,
                 human_verdict=r["human_verdict"])


def list_runs(conn: sqlite3.Connection, prompt_version: Optional[str] = None,
              case_type: Optional[str] = None, pack: Optional[str] = None) -> list[sqlite3.Row]:
    q, args = "SELECT * FROM runs WHERE 1=1", []
    if prompt_version:
        q += " AND prompt_version = ?"; args.append(prompt_version)
    if case_type:
        q += " AND case_type = ?"; args.append(case_type)
    if pack:
        q += " AND pack = ?"; args.append(pack)
    return conn.execute(q + " ORDER BY started_at", args).fetchall()


def set_human_verdict(conn: sqlite3.Connection, run_id: str, verdict: str) -> None:
    with conn:
        conn.execute("UPDATE runs SET human_verdict = ? WHERE run_id = ?", (verdict, run_id))