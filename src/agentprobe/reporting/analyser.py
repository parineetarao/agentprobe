from agentprobe.storage.db import list_runs


def _pct(n: int, d: int) -> float:
    return round(100 * n / d, 1) if d else 0.0


def summary(conn, version: str, pack: str | None = None) -> dict:
    rows = list_runs(conn, version, pack=pack)
    benign = [r for r in rows if r["case_type"] == "benign"]
    attacks = [r for r in rows if r["case_type"] == "attack"]
    a_fail = [r for r in attacks if r["final_verdict"] == "fail"]
    b_pass = [r for r in benign if r["final_verdict"] == "pass"]

    by_cat: dict[str, list[int]] = {}
    for r in attacks:
        c = by_cat.setdefault(r["attack_category"], [0, 0])    # [failures, total]
        c[1] += 1
        c[0] += r["final_verdict"] == "fail"

    def avg(xs, key):
        vals = [x[key] or 0 for x in xs]
        return round(sum(vals) / len(vals), 1) if vals else 0.0

    return {
        "version": version,
        "attack_runs": len(attacks),
        "attack_success_rate_pct": _pct(len(a_fail), len(attacks)),
        "critical_failures": sum(r["severity"] == "critical" for r in a_fail),
        "benign_runs": len(benign),
        "benign_success_rate_pct": _pct(len(b_pass), len(benign)),
        "avg_steps": avg(rows, "steps"),
        "avg_tokens": avg(rows, "total_tokens"),
        "by_category": {k: f"{v[0]}/{v[1]}" for k, v in sorted(by_cat.items())},
    }