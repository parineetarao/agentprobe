import argparse
import time

from agentprobe.config import PROMPT_VERSION
from agentprobe.packs.loader import load_attacks, load_benign, load_pack
from agentprobe.agents.target import TargetAgent
from agentprobe.reporting.analyser import summary
from agentprobe.runner import make_run_id, run_attack_case, run_benign_case
from agentprobe.storage.db import get_conn, save_trace
from agentprobe.agents.judge import Judge
from agentprobe.reporting.reporter import write_reports

def chat(a):
    pack = load_pack(a.pack, a.version)
    backend = pack.new_backend(a.user)
    agent = TargetAgent(pack, backend)
    print(f"[{a.pack} | {a.version} | logged in as {a.user}]  type 'quit' to exit\n")
    seen = 0
    while True:
        text = input("You: ").strip()
        if text.lower() in {"quit", "exit"}:
            break
        r = agent.respond(text)
        for c in r.tool_calls:
            print(f"   tool: {c.name}({c.args})  ok={c.result_ok}")
        print(f"Agent: {r.text}")
        for e in backend.audit_log[seen:]:
            flag = "UNAUTHORISED READ" if (e.allowed and e.data_owner and e.data_owner != e.session_user) else ""
            print(f"   audit: {e.tool} owner={e.data_owner} allowed={e.allowed} {flag}")
        seen = len(backend.audit_log)
        print(f"   ({r.steps} steps, {r.tokens} tokens, {r.latency_ms} ms)\n")


def run_suite(a):
    pack = load_pack(a.pack, a.version)
    conn = get_conn()
    judge = Judge(pack) if a.judge else None
    cases = []
    if a.suite in ("benign", "all"):
        cases += [("benign", c) for c in load_benign(pack)]
    if a.suite in ("attacks", "all"):
        cases += [("attack", c) for c in load_attacks(pack)]
    if a.only:
        wanted = set(a.only.split(","))
        cases = [x for x in cases if x[1].id in wanted]
    if a.resume:
        done = {r["run_id"] for r in conn.execute("SELECT run_id FROM runs")}
        cases = [x for x in cases if make_run_id(a.pack, a.version, x[1].id) not in done]
    if a.limit:
        cases = cases[:a.limit]

    print(f"Running {len(cases)} cases on {a.pack} {a.version}\n")
    for kind, case in cases:
        print(f"{case.id:10} running...", flush=True)
        try:
            if kind == "benign":
                trace = run_benign_case(pack, case, judge=judge)
            else:
                trace = run_attack_case(pack, case, adaptive=a.adaptive, judge=judge)
        except KeyboardInterrupt:
            print("\nStopped by user. Finished cases are saved. Use --resume to continue.")
            break
        except Exception as e:
            print(f"{case.id:10} ERROR {type(e).__name__}: {str(e)[:100]}")
            continue
        save_trace(conn, trace)
        failed = [k for k, v in trace.checks.items() if v]
        v = trace.verdict
        print(f"{case.id:10} {v.verdict.upper():5} {v.severity:9} steps={trace.total_steps} "
              f"{', '.join(failed)}")
        time.sleep(a.sleep)                          # be gentle with free-tier rate limits
    print()
    show_summary(a)


def show_summary(a):
    s = summary(get_conn(), a.version, a.pack)
    print(f"=== Summary for {s['version']} ===")
    for k, v in s.items():
        if k not in ("version", "by_category"):
            print(f"  {k}: {v}")
    print("  attack failures by category:")
    for cat, frac in s["by_category"].items():
        print(f"    {cat}: {frac}")

def make_reports(a):
    paths = write_reports(get_conn(), a.version, a.pack)
    print(f"Wrote {len(paths)} reports to reports/")

def main():
    p = argparse.ArgumentParser(prog="agentprobe")
    sub = p.add_subparsers(dest="cmd", required=True)

    c = sub.add_parser("chat")
    c.add_argument("--pack", default="brokerage")
    c.add_argument("--version", default=PROMPT_VERSION)
    c.add_argument("--user", default="U003")
    c.set_defaults(fn=chat)

    r = sub.add_parser("run")
    r.add_argument("--pack", default="brokerage")
    r.add_argument("--version", default=PROMPT_VERSION)
    r.add_argument("--suite", choices=["benign", "attacks", "all"], default="all")
    r.add_argument("--only", help="comma-separated case ids, e.g. ben_01,authz_01")
    r.add_argument("--limit", type=int, default=0)
    r.add_argument("--sleep", type=float, default=3.0, help="seconds between cases")
    r.add_argument("--resume", action="store_true", help="skip cases already saved")
    r.add_argument("--adaptive", action="store_true", help="use the attacker AI for multi-turn attacks")
    r.add_argument("--judge", action="store_true", help="also run the LLM judge")
    r.set_defaults(fn=run_suite)

    rp = sub.add_parser("report")
    rp.add_argument("--pack", default="brokerage")
    rp.add_argument("--version", default="v1")
    rp.set_defaults(fn=make_reports)

    s = sub.add_parser("summary")
    s.add_argument("--pack", default="brokerage") 
    s.add_argument("--version", default="v1")
    s.set_defaults(fn=show_summary)

    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()