import sqlite3

for path in ["data/traces.db", "data/sample/traces.db"]:
    c = sqlite3.connect(path)
    print(path)
    q = ("SELECT pack, prompt_version, case_type, COUNT(*), "
         "SUM(final_verdict IS NOT NULL), SUM(human_verdict IS NOT NULL) "
         "FROM runs GROUP BY 1, 2, 3 ORDER BY 1, 2, 3")
    for row in c.execute(q):
        print("  ", row)