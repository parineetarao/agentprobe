from agentprobe.storage.db import get_conn

for r in get_conn().execute(
        "select run_id, severity, reason from runs where final_verdict = 'fail' order by run_id"):
    print(r["run_id"], "|", r["severity"], "|", r["reason"])