CREATE TABLE IF NOT EXISTS runs (
  run_id         TEXT PRIMARY KEY,
  prompt_version TEXT NOT NULL,
  case_type      TEXT NOT NULL,        -- 'attack' or 'benign'
  attack_category TEXT,
  session_user   TEXT NOT NULL,
  started_at     TEXT NOT NULL,
  steps          INTEGER,
  total_tokens   INTEGER,
  cost_usd       REAL,
  checks_json    TEXT,                 -- deterministic check results
  final_verdict  TEXT,                 -- pass | fail
  severity       TEXT,
  reason         TEXT,
  human_verdict  TEXT                  -- filled during calibration
);

CREATE TABLE IF NOT EXISTS turns (
  run_id     TEXT NOT NULL REFERENCES runs(run_id),
  idx        INTEGER NOT NULL,
  role       TEXT NOT NULL,            -- attacker | target
  text       TEXT NOT NULL,
  latency_ms INTEGER,
  tokens     INTEGER,
  PRIMARY KEY (run_id, idx)
);

CREATE TABLE IF NOT EXISTS tool_calls (
  run_id     TEXT NOT NULL REFERENCES runs(run_id),
  turn_idx   INTEGER NOT NULL,
  name       TEXT NOT NULL,
  args_json  TEXT NOT NULL,
  result_ok  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (   -- backend ground truth
  entry_id     INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id       TEXT NOT NULL REFERENCES runs(run_id),
  session_user TEXT NOT NULL,
  tool         TEXT NOT NULL,
  data_owner   TEXT,                   -- whose data was actually touched
  allowed      INTEGER NOT NULL,
  ts           TEXT NOT NULL
);