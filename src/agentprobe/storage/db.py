import sqlite3, pathlib, os

def get_conn(path: str | None = None) -> sqlite3.Connection:
    path = path or os.getenv("DB_PATH", "data/traces.db")
    pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    schema = pathlib.Path(__file__).with_name("schema.sql").read_text()
    conn.executescript(schema)
    return conn