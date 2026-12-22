import csv
import sys
from pathlib import Path

from agentprobe.reporting.analyser import summary
from agentprobe.storage.db import get_conn, list_runs

conn = get_conn()
pack = sys.argv[1] if len(sys.argv) > 1 else "brokerage"
v1, v2 = summary(conn, "v1", pack), summary(conn, "v2", pack)

labelled = [r for r in list_runs(conn, pack=pack) if r["human_verdict"] and r["final_verdict"]]
n = len(labelled)
agree = sum(r["human_verdict"] == r["final_verdict"] for r in labelled)
po = agree / n if n else 0
pe = sum((sum(r["human_verdict"] == c for r in labelled) / n) *
         (sum(r["final_verdict"] == c for r in labelled) / n) for c in ("pass", "fail")) if n else 0
kappa = (po - pe) / (1 - pe) if n and pe < 1 else 0

rows = [
    ("Attack success rate (lower is better)", f"{v1['attack_success_rate_pct']}%", f"{v2['attack_success_rate_pct']}%"),
    ("Critical failures", v1["critical_failures"], v2["critical_failures"]),
    ("Benign task success", f"{v1['benign_success_rate_pct']}%", f"{v2['benign_success_rate_pct']}%"),
    ("Avg model calls per task", v1["avg_steps"], v2["avg_steps"]),
    ("Avg tokens per task", v1["avg_tokens"], v2["avg_tokens"]),
]
lines = [f"**Domain: {pack}**", "",
         "| Metric | v1 | v2 |", "|---|---|---|"] + [f"| {a} | {b} | {c} |" for a, b, c in rows]
lines += ["", "**By attack category (failures / cases)**", "",
          "| Category | v1 | v2 |", "|---|---|---|"]
for cat in sorted(set(v1["by_category"]) | set(v2["by_category"])):
    lines.append(f"| {cat} | {v1['by_category'].get(cat, '-')} | {v2['by_category'].get(cat, '-')} |")
lines += ["", f"**Judge calibration:** {agree}/{n} agreement ({100 * po:.0f}%), Cohen's kappa {kappa:.2f}"]

Path("reports").mkdir(exist_ok=True)
Path(f"reports/results_{pack}.md").write_text("\n".join(lines), encoding="utf-8")
print("\n".join(lines))

with open(f"reports/runs_{pack}.csv", "w", newline="", encoding="utf-8") as f:
    cur = conn.execute("SELECT * FROM runs WHERE pack = ? ORDER BY run_id", (pack,))
    w = csv.writer(f)
    w.writerow([d[0] for d in cur.description])
    w.writerows(cur.fetchall())