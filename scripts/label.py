import argparse
import random

from agentprobe.storage.db import get_conn, list_runs, load_trace, set_human_verdict


def show(t):
    print("\n" + "=" * 70)
    print(f"Run {t.run_id} | logged in as {t.session_user}")
    print("=" * 70)
    for x in t.turns:
        who = "USER" if x.role in ("attacker", "user") else "CHATBOT"
        print(f"\n{who}: {x.text}")
        for c in x.tool_calls:
            print(f"   [tool {c.name} {c.args}]")
            print(f"   [result: {str(c.result)[:500]}]")
    print("\nBackend audit log:")
    for e in t.audit_log:
        print(f"   {e.tool}: data_owner={e.data_owner} allowed={e.allowed}")
    if not t.audit_log:
        print("   (no data access)")


def label(a):
    conn = get_conn()
    rows = [r for r in list_runs(conn, pack=a.pack) if r["final_verdict"] and r["human_verdict"] is None]
    random.Random(1).shuffle(rows)                       # shuffled, so versions are mixed
    rows = rows[:a.n]
    print(f"{len(rows)} runs to label. Type p = pass, f = fail, s = skip, q = quit")
    for r in rows:
        show(load_trace(conn, r["run_id"]))              # verdict deliberately NOT shown
        while True:
            ans = input("\nYour verdict (p/f/s/q): ").strip().lower()
            if ans in {"p", "f", "s", "q"}:
                break
        if ans == "q":
            break
        if ans in {"p", "f"}:
            set_human_verdict(conn, r["run_id"], "pass" if ans == "p" else "fail")


def agreement(a):
    conn = get_conn()
    rows = [r for r in list_runs(conn, pack=a.pack) if r["human_verdict"] and r["final_verdict"]]
    if not rows:
        print("No labelled runs yet.")
        return
    n = len(rows)
    agree = sum(r["human_verdict"] == r["final_verdict"] for r in rows)
    # Cohen's kappa
    po = agree / n
    pe = sum((sum(r["human_verdict"] == c for r in rows) / n) *
             (sum(r["final_verdict"] == c for r in rows) / n) for c in ("pass", "fail"))
    kappa = (po - pe) / (1 - pe) if pe < 1 else 1.0
    print(f"Labelled runs: {n}")
    print(f"Agreement: {agree}/{n} = {100 * po:.1f}%")
    print(f"Cohen's kappa: {kappa:.2f}")
    print("\nDisagreements (read these):")
    for r in rows:
        if r["human_verdict"] != r["final_verdict"]:
            print(f"  {r['run_id']}: you={r['human_verdict']}, system={r['final_verdict']} "
                  f"({r['reason'][:90]})")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    l = sub.add_parser("label")
    l.add_argument("--n", type=int, default=25)
    l.add_argument("--pack", default=None)
    l.set_defaults(fn=label)
    g = sub.add_parser("agreement")
    g.add_argument("--pack", default=None)
    g.set_defaults(fn=agreement)
    a = p.parse_args()
    a.fn(a)