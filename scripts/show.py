import sys
from agentprobe.storage.db import get_conn, load_trace

t = load_trace(get_conn(), sys.argv[1])
for x in t.turns:
    print(x.role.upper() + ":", x.text)
    for c in x.tool_calls:
        print("   tool:", c.name, c.args)
    print()
print("checks failed:", [k for k, v in t.checks.items() if v])
print("verdict:", t.verdict.verdict, t.verdict.severity, "-", t.verdict.reason)