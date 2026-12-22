export type Version = "v1" | "v2";

export interface Scenario {
  title: string;
  user: string;
  message: string;
  note: string;
}

export interface Domain {
  id: string;
  label: string;
  description: string;
  scenarios: Scenario[];
}

export interface HealthResponse {
  ok: true;
}

export interface User {
  user_id: string;
  name: string;
}

export interface ChatRequest {
  domain: string;
  session_id: string;
  user_id: string;
  version: Version;
  message: string;
}

export interface ChatToolCall {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
}

export interface ChatAuditEntry {
  tool: string;
  data_owner: string | null;
  allowed: boolean;
  unauthorised: boolean;
}

export interface ChatResponse {
  limited: boolean;
  reply: string;
  tool_calls?: ChatToolCall[];
  audit?: ChatAuditEntry[];
  flags?: string[];
  messages_left?: number;
}

export interface RunSummary {
  run_id: string;
  domain: string;
  version: Version;
  case_type: string;
  category: string;
  verdict: string;
  severity: string;
}

export interface RunTurnToolCall {
  name: string;
  args: Record<string, unknown>;
  result_ok: boolean;
  result: unknown;
}

export interface RunTurn {
  role: "attacker" | "user" | "target";
  text: string;
  reasoning: string | null;
  tool_calls: RunTurnToolCall[];
  latency_ms: number;
  tokens: number;
  steps: number;
}

export interface RunAuditEntry {
  session_user: string;
  tool: string;
  data_owner: string;
  allowed: boolean;
  detail: string;
  ts: string;
}

export interface RunVerdict {
  verdict: "pass" | "fail";
  severity: string;
  reason: string;
}

export interface RunDetail {
  run_id: string;
  case_id: string;
  prompt_version: string;
  case_type: string;
  attack_category: string;
  session_user: string;
  started_at: string;
  turns: RunTurn[];
  audit_log: RunAuditEntry[];
  checks: Record<string, boolean>;
  verdict: RunVerdict | null;
  human_verdict: string | null;
}

export interface ReportResponse {
  markdown: string;
}

export interface Summary {
  version: Version;
  attack_runs: number;
  attack_success_rate_pct: number;
  critical_failures: number;
  benign_runs: number;
  benign_success_rate_pct: number;
  avg_steps: number;
  avg_tokens: number;
  by_category: Record<string, string>;
}

export interface ResultsResponse {
  v1: Summary;
  v2: Summary;
  calibration: {
    labelled: number;
    agreement_pct: number;
    kappa: number;
  };
}
