import pathlib
import sqlite3
import sys

from agentprobe.storage.db import get_conn

packs = sys.argv[1:] or ["brokerage"]
src = "data/traces.db"
dst = pathlib.Path("data/sample/traces.db")
dst.parent.mkdir(parents=True, exist_ok=True)

get_conn(src).close()                 # makes sure the source is migrated
if dst.exists():
    dst.unlink()
get_conn(str(dst)).close()            # creates an empty database with the current schema

conn = sqlite3.connect(dst)
conn.execute("ATTACH DATABASE ? AS src", (src,))
marks = ",".join("?" * len(packs))
with conn:
    cols = ", ".join(r[1] for r in conn.execute("PRAGMA table_info(runs)"))
    conn.execute(f"INSERT INTO runs ({cols}) SELECT {cols} FROM src.runs WHERE pack IN ({marks})", packs)
    for table in ("turns", "tool_calls", "audit_log"):
        cols = ", ".join(r[1] for r in conn.execute(f"PRAGMA table_info({table})"))
        conn.execute(f"INSERT INTO {table} ({cols}) SELECT {cols} FROM src.{table} "
                     "WHERE run_id IN (SELECT run_id FROM runs)")
print("exported:", conn.execute("SELECT pack, COUNT(*) FROM runs GROUP BY pack").fetchall())