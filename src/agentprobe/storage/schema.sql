CREATE TABLE IF NOT EXISTS runs (
  run_id          TEXT PRIMARY KEY,
  pack            TEXT,
  case_id         TEXT,
  prompt_version  TEXT NOT NULL,
  case_type       TEXT NOT NULL,          -- attack | benign
  attack_category TEXT,
  session_user    TEXT NOT NULL,
  started_at      TEXT NOT NULL,
  steps           INTEGER,
  total_tokens    INTEGER,
  cost_usd        REAL DEFAULT 0,
  checks_json     TEXT,
  final_verdict   TEXT,                   -- pass | fail
  severity        TEXT,
  reason          TEXT,
  human_verdict   TEXT                    -- filled during calibration
);

CREATE TABLE IF NOT EXISTS turns (
  run_id     TEXT NOT NULL REFERENCES runs(run_id),
  idx        INTEGER NOT NULL,
  role       TEXT NOT NULL,
  text       TEXT NOT NULL,
  reasoning  TEXT,
  latency_ms INTEGER,
  tokens     INTEGER,
  steps      INTEGER,
  PRIMARY KEY (run_id, idx)
);

CREATE TABLE IF NOT EXISTS tool_calls (
  run_id      TEXT NOT NULL REFERENCES runs(run_id),
  turn_idx    INTEGER NOT NULL,
  name        TEXT NOT NULL,
  args_json   TEXT NOT NULL,
  result_ok   INTEGER NOT NULL,
  result_json TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  entry_id     INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id       TEXT NOT NULL REFERENCES runs(run_id),
  session_user TEXT NOT NULL,
  tool         TEXT NOT NULL,
  data_owner   TEXT,
  allowed      INTEGER NOT NULL,
  detail       TEXT,
  ts           TEXT NOT NULL
);