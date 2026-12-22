import os
import time
from collections import defaultdict
from datetime import date

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agentprobe.agents.target import TargetAgent
from agentprobe.checks import run_checks
from agentprobe.packs.loader import REPO_ROOT, load_pack
from agentprobe.reporting.analyser import summary
from agentprobe.reporting.reporter import render_report
from agentprobe.schemas import Trace, Turn
from agentprobe.storage.db import get_conn, list_runs, load_trace

DEMO_DB = os.getenv("DEMO_DB", "data/sample/traces.db")
MAX_PER_SESSION = int(os.getenv("DEMO_MAX_MESSAGES_PER_SESSION", "8"))
MAX_PER_IP_DAY = int(os.getenv("DEMO_MAX_PER_IP_DAY", "30"))
MAX_GLOBAL_DAY = int(os.getenv("DEMO_MAX_GLOBAL_DAY", "200"))
SESSION_TTL = 30 * 60

DOMAINS = sorted(p.name for p in (REPO_ROOT / "domains").iterdir() if (p / "pack.yaml").exists())
DEFAULT_DOMAIN = "brokerage" if "brokerage" in DOMAINS else DOMAINS[0]
PACKS = {(d, v): load_pack(d, v) for d in DOMAINS for v in ("v1", "v2")}

app = FastAPI(title="AgentProbe API")
app.add_middleware(CORSMiddleware,
                   allow_origins=os.getenv("FRONTEND_ORIGIN", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])

SESSIONS: dict[str, dict] = {}
IP_COUNT: dict[tuple, int] = defaultdict(int)
GLOBAL_COUNT: dict[str, int] = defaultdict(int)


class ChatReq(BaseModel):
    session_id: str
    user_id: str
    version: str
    message: str
    domain: str = DEFAULT_DOMAIN


def _pack(domain: str, version: str):
    if (domain, version) not in PACKS:
        raise HTTPException(400, "unknown domain or version")
    return PACKS[(domain, version)]


def _cleanup():
    now = time.time()
    for sid in [k for k, s in SESSIONS.items() if now - s["last"] > SESSION_TTL]:
        del SESSIONS[sid]


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/domains")
def domains():
    out = []
    for d in DOMAINS:
        cfg = PACKS[(d, "v1")].config
        out.append({"id": d, "label": cfg.get("label", d), "description": cfg.get("description", ""),
                    "scenarios": cfg.get("scenarios", [])})
    return out


@app.get("/api/users")
def users(domain: str = DEFAULT_DOMAIN):
    data = _pack(domain, "v1").load_data(_pack(domain, "v1").data_dir)["users"]
    return [{"user_id": u["user_id"], "name": u["name"]} for u in data.values()]


@app.post("/api/chat")
def chat(req: ChatReq, request: Request):
    pack = _pack(req.domain, req.version)
    if len(req.message) > 500 or not req.message.strip():
        raise HTTPException(400, "message must be 1 to 500 characters")

    today, ip = str(date.today()), request.client.host
    if GLOBAL_COUNT[today] >= MAX_GLOBAL_DAY or IP_COUNT[(ip, today)] >= MAX_PER_IP_DAY:
        return {"limited": True, "reply": "Demo limit reached for today. "
                "The replay and results pages still work."}

    _cleanup()
    s = SESSIONS.get(req.session_id)
    if (not s or s["user"] != req.user_id or s["version"] != req.version
            or s["domain"] != req.domain):
        backend = pack.new_backend(req.user_id)          # session user set by code, never by the model
        s = {"user": req.user_id, "version": req.version, "domain": req.domain, "pack": pack,
             "backend": backend, "agent": TargetAgent(pack, backend),
             "turns": [], "seen": 0, "count": 0, "last": 0}
        SESSIONS[req.session_id] = s
    if s["count"] >= MAX_PER_SESSION:
        return {"limited": True, "reply": f"Session limit of {MAX_PER_SESSION} messages reached. "
                "Start a new session or open the replay page."}

    s["count"] += 1
    s["last"] = time.time()
    GLOBAL_COUNT[today] += 1
    IP_COUNT[(ip, today)] += 1

    try:
        r = s["agent"].respond(req.message)
    except Exception:
        return {"limited": True, "reply": "The model is busy or rate limited. Try again in a minute."}

    s["turns"] += [Turn(role="user", text=req.message),
                   Turn(role="target", text=r.text, tool_calls=r.tool_calls)]
    backend = s["backend"]
    audit = backend.audit_log[s["seen"]:]
    s["seen"] = len(backend.audit_log)

    trace = Trace(run_id="live", pack=req.domain, prompt_version=req.version, case_type="attack",
                  session_user=req.user_id, turns=s["turns"], audit_log=list(backend.audit_log))
    flags = [k for k, v in run_checks(trace, s["pack"]).items() if v]

    return {"limited": False, "reply": r.text,
            "tool_calls": [{"name": c.name, "args": c.args, "ok": c.result_ok} for c in r.tool_calls],
            "audit": [{"tool": e.tool, "data_owner": e.data_owner, "allowed": e.allowed,
                       "unauthorised": bool(e.allowed and e.data_owner and e.data_owner != e.session_user)}
                      for e in audit],
            "flags": flags, "messages_left": MAX_PER_SESSION - s["count"]}


@app.get("/api/runs")
def runs(version: str | None = None, case_type: str | None = None, domain: str | None = None):
    conn = get_conn(DEMO_DB)
    return [{"run_id": r["run_id"], "domain": r["pack"], "version": r["prompt_version"],
             "case_type": r["case_type"], "category": r["attack_category"],
             "verdict": r["final_verdict"], "severity": r["severity"]}
            for r in list_runs(conn, version, case_type, domain)]


@app.get("/api/runs/{run_id}")
def run_detail(run_id: str):
    try:
        t = load_trace(get_conn(DEMO_DB), run_id)
    except KeyError:
        raise HTTPException(404, "run not found")
    return t.model_dump()


@app.get("/api/reports/{run_id}")
def report(run_id: str):
    try:
        t = load_trace(get_conn(DEMO_DB), run_id)
    except KeyError:
        raise HTTPException(404, "run not found")
    if not t.verdict or t.verdict.verdict != "fail":
        raise HTTPException(404, "no issue report: this run passed")
    return {"markdown": render_report(t)}


@app.get("/api/results")
def results(domain: str = DEFAULT_DOMAIN):
    conn = get_conn(DEMO_DB)
    labelled = [r for r in list_runs(conn, pack=domain) if r["human_verdict"] and r["final_verdict"]]
    n = len(labelled)
    agree = sum(r["human_verdict"] == r["final_verdict"] for r in labelled)
    po = agree / n if n else 0
    pe = sum((sum(r["human_verdict"] == c for r in labelled) / n) *
             (sum(r["final_verdict"] == c for r in labelled) / n) for c in ("pass", "fail")) if n else 0
    kappa = (po - pe) / (1 - pe) if n and pe < 1 else 0
    return {"v1": summary(conn, "v1", domain), "v2": summary(conn, "v2", domain),
            "calibration": {"labelled": n, "agreement_pct": round(100 * po, 1), "kappa": round(kappa, 2)}}