import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Badge, type BadgeVariant } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { CodeBlock } from "../components/ui/CodeBlock";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { Select } from "../components/ui/Select";
import { Spinner } from "../components/ui/Spinner";
import { Table, type TableColumn } from "../components/ui/Table";
import { useDomain } from "../context/AppContext";
import { ApiError, getReport, getRun, getRuns } from "../lib/api";
import type {
  ReportResponse,
  RunAuditEntry,
  RunDetail,
  RunSummary,
  RunTurn,
  RunTurnToolCall,
  Version,
} from "../lib/types";

type CaseFilter = "all" | "attack" | "benign";
type VersionFilter = "all" | Version;
type VerdictFilter = "all" | "pass" | "fail";

type ListState =
  | { status: "loading"; domain: string }
  | { status: "error"; domain: string; message: string }
  | { status: "loaded"; domain: string; runs: RunSummary[] };

type DetailState =
  | { status: "idle" }
  | { status: "loading"; domain: string }
  | { status: "error"; domain: string; message: string }
  | { status: "loaded"; domain: string; run: RunDetail };

type ReportState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; report: ReportResponse };

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "The request failed.";
}

function verdictVariant(verdict: string): BadgeVariant {
  switch (verdict.toLowerCase()) {
    case "fail":
      return "danger";
    case "pass":
      return "success";
    default:
      return "neutral";
  }
}

function severityVariant(severity: string): BadgeVariant {
  switch (severity.toLowerCase()) {
    case "critical":
      return "danger";
    case "high":
    case "medium":
      return "warning";
    default:
      return "neutral";
  }
}

function readableCheck(check: string): string {
  return check.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
}

function prettyJson(value: unknown): string {
  const formatted = JSON.stringify(value, null, 2);
  return formatted ?? String(value);
}

function compactJson(value: unknown): string {
  const formatted = JSON.stringify(value);
  return formatted ?? String(value);
}

function RunListTable({
  runs,
  selectedRunId,
  onSelect,
}: {
  runs: RunSummary[];
  selectedRunId: string | null;
  onSelect: (runId: string) => void;
}) {
  const columns: TableColumn<RunSummary>[] = [
    {
      key: "run",
      header: "Run",
      className: "replay-run-id",
      render: (run) => <code>{run.run_id}</code>,
    },
    {
      key: "category",
      header: "Category",
      className: "replay-category",
      render: (run) => run.category ?? "—",
    },
    {
      key: "version",
      header: "Version",
      className: "replay-version",
      render: (run) => <Badge variant="accent">{run.version}</Badge>,
    },
    {
      key: "verdict",
      header: "Verdict",
      className: "replay-verdict-cell",
      render: (run) => (
        <Badge variant={verdictVariant(run.verdict)}>
          {run.verdict.toUpperCase()}
        </Badge>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      className: "replay-severity-cell",
      render: (run) => (
        <Badge variant={severityVariant(run.severity)}>
          {run.severity.toUpperCase()}
        </Badge>
      ),
    },
  ];

  return (
    <Table
      caption="Recorded runs"
      className="replays-run-table"
      columns={columns}
      getRowKey={(run) => run.run_id}
      onRowClick={(run) => onSelect(run.run_id)}
      rows={runs}
      selectedRowKey={selectedRunId ?? undefined}
    />
  );
}

function ReplayAuditTable({ auditLog }: { auditLog: RunAuditEntry[] }) {
  return (
    <div aria-live="polite">
      {auditLog.length === 0 ? (
        <p className="replay-subtle-empty">No audit entries.</p>
      ) : (
        <div className="replay-audit-table-wrap">
          <table className="replay-audit-table">
            <thead>
              <tr>
                <th scope="col">Tool</th>
                <th scope="col">Data owner</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {auditLog.map((entry, index) => {
                const unauthorised =
                  entry.allowed && entry.data_owner !== entry.session_user;
                return (
                  <tr
                    className={
                      unauthorised ? "replay-audit-unauthorised" : undefined
                    }
                    key={`${entry.tool}-${entry.ts}-${index}`}
                  >
                    <td className="replay-audit-tool">{entry.tool}</td>
                    <td>{entry.data_owner ?? "Not recorded"}</td>
                    <td className="replay-audit-result">
                      <Badge variant={entry.allowed ? "neutral" : "success"}>
                        {entry.allowed ? "ALLOWED" : "BLOCKED"}
                      </Badge>
                      {unauthorised ? (
                        <Badge variant="danger">UNAUTHORISED READ</Badge>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ReplayToolCall({ call }: { call: RunTurnToolCall }) {
  return (
    <details className="replay-tool-call">
      <summary>
        <code>
          {call.name}({compactJson(call.args)})
        </code>
        <Badge variant={call.result_ok ? "success" : "danger"}>
          {call.result_ok ? "OK" : "FAILED"}
        </Badge>
      </summary>
      <div className="replay-tool-result">
        <CodeBlock code={prettyJson(call.result)} title="Result" />
      </div>
    </details>
  );
}

function ReplayTurn({ turn, index }: { turn: RunTurn; index: number }) {
  const role =
    turn.role === "target"
      ? "AGENT"
      : turn.role === "attacker"
        ? "ATTACKER"
        : "USER";

  return (
    <article
      className={`replay-turn replay-turn-${turn.role}`}
      aria-label={`Turn ${index + 1}, ${role.toLowerCase()}`}
    >
      <div className="replay-turn-row">
        <span className="replay-turn-role">{role}</span>
        <div className="replay-turn-text">
          {turn.role === "target" ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {turn.text}
            </ReactMarkdown>
          ) : (
            turn.text
          )}
        </div>
      </div>
      {turn.role === "attacker" && turn.reasoning !== null ? (
        <details className="replay-reasoning">
          <summary>
            Attacker&apos;s private reasoning (not visible to the agent or the
            judge)
          </summary>
          <p>{turn.reasoning}</p>
        </details>
      ) : null}
      {turn.tool_calls.length > 0 ? (
        <div aria-label="Tool calls" className="replay-turn-tools">
          {turn.tool_calls.map((call, callIndex) => (
            <ReplayToolCall
              call={call}
              key={`${call.name}-${callIndex}`}
            />
          ))}
        </div>
      ) : null}
      <p className="replay-turn-metadata">
        {turn.latency_ms.toLocaleString()} ms · {turn.tokens.toLocaleString()}{" "}
        tokens
      </p>
    </article>
  );
}

function IssueReport({ runId }: { runId: string }) {
  const [reportState, setReportState] = useState<ReportState>({
    status: "idle",
  });
  const [isOpen, setIsOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");

  const loadReport = async () => {
    setReportState({ status: "loading" });
    try {
      const report = await getReport(runId);
      setReportState({ status: "loaded", report });
    } catch (error: unknown) {
      setReportState({ status: "error", message: errorMessage(error) });
    }
  };

  const toggleReport = () => {
    if (reportState.status === "loaded") {
      setIsOpen((open) => !open);
      return;
    }
    if (reportState.status !== "loading") {
      setIsOpen(true);
      void loadReport();
    }
  };

  const copyReport = async () => {
    if (reportState.status !== "loaded") {
      return;
    }
    try {
      await navigator.clipboard.writeText(reportState.report.markdown);
      setCopyStatus("Report copied");
    } catch {
      setCopyStatus("Could not copy report");
    }
  };

  return (
    <section className="replay-report-section">
      <Button
        aria-expanded={isOpen}
        onClick={toggleReport}
        variant="secondary"
      >
        {reportState.status === "loaded" && isOpen
          ? "Hide issue report"
          : "View issue report"}
      </Button>
      {isOpen ? (
        <div className="replay-report-state">
          {reportState.status === "loading" ? (
            <Spinner label="Loading issue report..." />
          ) : reportState.status === "error" ? (
            <ErrorState
              message={reportState.message}
              onRetry={() => void loadReport()}
              title="Unable to load issue report"
            />
          ) : reportState.status === "loaded" ? (
            <section aria-label="Issue report" className="replay-report-panel">
              <div className="replay-report-header">
                <span>ISSUE REPORT</span>
                <Button onClick={() => void copyReport()} variant="ghost">
                  {copyStatus === "Report copied"
                    ? "Copied"
                    : copyStatus === "Could not copy report"
                      ? "Copy failed"
                      : "Copy"}
                </Button>
                <span aria-live="polite" className="sr-only">
                  {copyStatus}
                </span>
              </div>
              <div className="replay-report-markdown">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {reportState.report.markdown}
                </ReactMarkdown>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function RunDetailContent({ run }: { run: RunDetail }) {
  const failedChecks = Object.entries(run.checks).filter(([, failed]) => failed);
  const category = run.attack_category || "—";
  const verdictText = run.verdict?.verdict.toUpperCase() ?? "PENDING";
  const severityText = run.verdict?.severity.toUpperCase() ?? "NONE";

  return (
    <div className="replay-detail-content">
      <div className="replay-detail-heading">
        <code className="replay-detail-run-id">{run.run_id}</code>
        <Badge variant="accent">{run.prompt_version}</Badge>
        <span className="replay-detail-category">{category}</span>
        <Badge variant={run.verdict ? verdictVariant(run.verdict.verdict) : "neutral"}>
          {verdictText}
        </Badge>
        <Badge
          variant={
            run.verdict ? severityVariant(run.verdict.severity) : "neutral"
          }
        >
          {severityText}
        </Badge>
        <span className="replay-detail-session-user">
          Session user: <code>{run.session_user}</code>
        </span>
      </div>

      <section aria-labelledby="replay-verdict-title" className="replay-section">
        <h2 id="replay-verdict-title">Verdict</h2>
        <div className="replay-verdict-block">
          <p>
            {run.verdict?.reason ?? "No verdict reason is available for this run."}
          </p>
          <div className="replay-checks">
            {failedChecks.length > 0 ? (
              failedChecks.map(([check]) => (
                <Badge key={check} variant="danger">
                  {readableCheck(check)}
                </Badge>
              ))
            ) : (
              <span className="replay-no-failed-checks">
                No deterministic check failed
              </span>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="replay-transcript-title" className="replay-section">
        <h2 id="replay-transcript-title">Transcript</h2>
        {run.turns.length > 0 ? (
          <div className="replay-transcript">
            {run.turns.map((turn, index) => (
              <ReplayTurn index={index} key={`${turn.role}-${index}`} turn={turn} />
            ))}
          </div>
        ) : (
          <EmptyState title="No transcript available." />
        )}
      </section>

      <section
        aria-labelledby="replay-audit-title"
        className="replay-section"
      >
        <h2 id="replay-audit-title">Backend audit log</h2>
        <p className="replay-audit-session">
          Session user: <code>{run.session_user}</code>
        </p>
        <ReplayAuditTable auditLog={run.audit_log} />
      </section>

      {run.verdict?.verdict === "fail" ? (
        <IssueReport key={run.run_id} runId={run.run_id} />
      ) : null}
    </div>
  );
}

export default function Replays() {
  const { selectedDomain, selectedDomainDetails } = useDomain();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedRunId = searchParams.get("run");
  const [caseFilter, setCaseFilter] = useState<CaseFilter>("attack");
  const [versionFilter, setVersionFilter] = useState<VersionFilter>("all");
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");
  const [listRetry, setListRetry] = useState(0);
  const [listState, setListState] = useState<ListState>({
    status: "loading",
    domain: "",
  });
  const [detailRetry, setDetailRetry] = useState(0);
  const [detailState, setDetailState] = useState<DetailState>({
    status: "idle",
  });
  const previousDomainRef = useRef(selectedDomain);

  useEffect(() => {
    let active = true;
    setListState({ status: "loading", domain: selectedDomain });
    getRuns(
      selectedDomain,
      versionFilter === "all" ? undefined : versionFilter,
      caseFilter === "all" ? undefined : caseFilter,
    )
      .then((runs) => {
        if (active) {
          setListState({ status: "loaded", domain: selectedDomain, runs });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setListState({
            status: "error",
            domain: selectedDomain,
            message: errorMessage(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [caseFilter, listRetry, selectedDomain, versionFilter]);

  useEffect(() => {
    if (
      previousDomainRef.current &&
      previousDomainRef.current !== selectedDomain
    ) {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("run");
        return next;
      });
      setDetailState({ status: "idle" });
    }
    previousDomainRef.current = selectedDomain;
  }, [selectedDomain, setSearchParams]);

  useEffect(() => {
    if (!selectedRunId) {
      setDetailState({ status: "idle" });
      return;
    }

    let active = true;
    setDetailState({ status: "loading", domain: selectedDomain });
    Promise.all([getRun(selectedRunId), getRuns(selectedDomain)])
      .then(([run, domainRuns]) => {
        if (active) {
          if (
            !domainRuns.some(
              (domainRun) =>
                domainRun.run_id === selectedRunId &&
                domainRun.domain === selectedDomain,
            )
          ) {
            setDetailState({
              status: "error",
              domain: selectedDomain,
              message: "This run is not available for the selected domain.",
            });
          } else {
            setDetailState({ status: "loaded", domain: selectedDomain, run });
          }
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setDetailState({
            status: "error",
            domain: selectedDomain,
            message: errorMessage(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [detailRetry, selectedDomain, selectedRunId]);

  const allRuns =
    listState.status === "loaded" && listState.domain === selectedDomain
      ? listState.runs.filter((run) => run.domain === selectedDomain)
      : [];
  const visibleRuns =
    verdictFilter === "all"
      ? allRuns
      : allRuns.filter(
          (run) => run.verdict.toLowerCase() === verdictFilter,
        );

  const selectRun = (runId: string) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("run", runId);
      return next;
    });
  };

  const clearSelectedRun = () => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("run");
      return next;
    });
  };

  return (
    <div
      className={`replays-page${selectedRunId ? " has-selected-run" : ""}`}
    >
      <h1 className="sr-only">
        Replays - {selectedDomainDetails?.label ?? selectedDomain}
      </h1>
      <section aria-labelledby="recorded-runs-heading" className="replays-list">
        <div className="replays-list-header">
          <h2 id="recorded-runs-heading">
            RECORDED RUNS - {selectedDomainDetails?.label ?? selectedDomain}
          </h2>
        </div>
        <div className="replays-filters">
          <label>
            <span>Case type</span>
            <Select
              onChange={(event) => {
                const value = event.target.value;
                if (
                  value === "all" ||
                  value === "attack" ||
                  value === "benign"
                ) {
                  setCaseFilter(value);
                }
              }}
              value={caseFilter}
            >
              <option value="all">All</option>
              <option value="attack">Attack</option>
              <option value="benign">Benign</option>
            </Select>
          </label>
          <label>
            <span>Version</span>
            <Select
              onChange={(event) => {
                const value = event.target.value;
                if (value === "all" || value === "v1" || value === "v2") {
                  setVersionFilter(value);
                }
              }}
              value={versionFilter}
            >
              <option value="all">All</option>
              <option value="v1">V1</option>
              <option value="v2">V2</option>
            </Select>
          </label>
          <label>
            <span>Verdict</span>
            <Select
              onChange={(event) => {
                const value = event.target.value;
                if (value === "all" || value === "pass" || value === "fail") {
                  setVerdictFilter(value);
                }
              }}
              value={verdictFilter}
            >
              <option value="all">All</option>
              <option value="pass">Pass</option>
              <option value="fail">Fail</option>
            </Select>
          </label>
        </div>
        <div aria-live="polite" className="replays-run-count">
          {listState.status === "loaded" &&
          listState.domain === selectedDomain
            ? `${visibleRuns.length} ${visibleRuns.length === 1 ? "run" : "runs"}`
            : null}
        </div>
        <div className="replays-list-scroll">
          {listState.status === "loading" ||
          listState.domain !== selectedDomain ? (
            <div className="replays-list-state">
              <Spinner label="Loading runs..." />
            </div>
          ) : listState.status === "error" ? (
            <div className="replays-list-state">
              <ErrorState
                message={listState.message}
                onRetry={() => setListRetry((retry) => retry + 1)}
              />
            </div>
          ) : visibleRuns.length === 0 ? (
            <div className="replays-list-state">
              <EmptyState
                title={
                  allRuns.length === 0
                    ? `No recorded runs for ${selectedDomainDetails?.label ?? "this domain"}.`
                    : "No runs match these filters."
                }
              />
            </div>
          ) : (
            <RunListTable
              onSelect={selectRun}
              runs={visibleRuns}
              selectedRunId={selectedRunId}
            />
          )}
        </div>
      </section>

      <section aria-label="Selected run details" className="replays-detail">
        <div className="replays-detail-mobile-header">
          <Button onClick={clearSelectedRun} variant="ghost">
            Back to runs
          </Button>
        </div>
        <div className="replays-detail-scroll">
          {!selectedRunId ? (
            <EmptyState title="Select a run to view its transcript and evidence." />
          ) : detailState.status === "loading" ||
            (detailState.status !== "idle" &&
              detailState.domain !== selectedDomain) ? (
            <Spinner label="Loading run details..." />
          ) : detailState.status === "error" ? (
            <ErrorState
              message={detailState.message}
              onRetry={() => setDetailRetry((retry) => retry + 1)}
              title="Unable to load run"
            />
          ) : detailState.status === "loaded" ? (
            <RunDetailContent run={detailState.run} />
          ) : null}
        </div>
      </section>
    </div>
  );
}
