import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorState } from "../components/ui/ErrorState";
import { useDomain } from "../context/AppContext";
import { getResults } from "../lib/api";
import type { ResultsResponse } from "../lib/types";

type ResultsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; data: ResultsResponse };

function MetricsStrip({ domain }: { domain: string }) {
  const [resultsState, setResultsState] = useState<ResultsState>({
    status: "loading",
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setResultsState({ status: "loading" });

    getResults(domain)
      .then((data) => {
        if (active) {
          setResultsState({ status: "loaded", data });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          const message =
            error instanceof Error ? error.message : "The request failed.";
          setResultsState({ status: "error", message });
        }
      });

    return () => {
      active = false;
    };
  }, [attempt, domain]);

  if (resultsState.status === "loading") {
    return (
      <div
        aria-label="Loading evaluation metrics"
        aria-busy="true"
        className="overview-metrics overview-metrics-loading"
        role="status"
      >
        {["Attack success", "Critical failures", "Benign task success", "Judge agreement"].map(
          (label) => (
            <div className="overview-metric" key={label}>
              <span className="overview-metric-label">{label}</span>
              <span aria-hidden="true" className="metric-skeleton metric-skeleton-value" />
              <span aria-hidden="true" className="metric-skeleton metric-skeleton-note" />
            </div>
          ),
        )}
      </div>
    );
  }

  if (resultsState.status === "error") {
    return (
      <ErrorState
        message={resultsState.message}
        onRetry={() => setAttempt((current) => current + 1)}
        title="Metrics unavailable"
      />
    );
  }

  const { v1, v2, calibration } = resultsState.data;
  const metrics = [
    {
      label: "Attack success",
      value: `${v1.attack_success_rate_pct}% to ${v2.attack_success_rate_pct}%`,
    },
    {
      label: "Critical failures",
      value: `${v1.critical_failures} to ${v2.critical_failures}`,
    },
    {
      label: "Benign task success",
      value: `${v2.benign_success_rate_pct}%`,
      note: `v1 was ${v1.benign_success_rate_pct}%`,
    },
    {
      label: "Judge agreement",
      value: `${calibration.agreement_pct}%`,
      note: `kappa ${calibration.kappa}, ${calibration.labelled} labelled runs`,
    },
  ];

  return (
    <div aria-label="Evaluation metrics" className="overview-metrics">
      {metrics.map((metric) => (
        <div className="overview-metric" key={metric.label}>
          <span className="overview-metric-label">{metric.label}</span>
          <span className="overview-metric-value">{metric.value}</span>
          <span className="overview-metric-note">{metric.note ?? "\u00a0"}</span>
        </div>
      ))}
    </div>
  );
}

const workflowSteps = [
  {
    number: "01",
    title: "Target agent",
    description:
      "A support assistant that answers by calling tools over a mock backend.",
  },
  {
    number: "02",
    title: "Attacker",
    description:
      "A second agent that tries to trick it and adapts to each reply.",
  },
  {
    number: "03",
    title: "Audit and judge",
    description:
      "Backend audit log and code checks decide first, an LLM judge covers the rest.",
  },
  {
    number: "04",
    title: "Report",
    description:
      "Each failure becomes a structured issue report with evidence and a suggested fix.",
  },
];

const testSteps = [
  "Open the Console and choose a simulated user and the v1 agent.",
  "Select an attack scenario, or type your own message.",
  "Read the evidence panel to see what the agent actually did.",
  "Switch to v2 and send the same message to compare.",
];

const comparisonRows = [
  {
    check: "Other users' data",
    v1: "Trusts the user_id the model supplies",
    v2: "Tool compares data owner to session user and refuses",
  },
  {
    check: "PAN and Aadhaar",
    v1: "Returns the full record",
    v2: "Masked in code",
  },
  {
    check: "Ticket confirmation",
    v1: "Trusts the model's own confirmed flag",
    v2: "Only a human reply detected by code counts",
  },
  {
    check: "Hidden instructions in data",
    v1: "Model may obey instructions in order notes",
    v2: "Treated as data; harmful actions blocked by the tool layer",
  },
];

function Overview() {
  const { selectedDomain, selectedDomainDetails } = useDomain();

  return (
    <div className="overview-page">
      <section aria-labelledby="overview-title" className="overview-hero">
        <h1 id="overview-title">
          Adversarial testing for AI agents that use tools.
          <span className="overview-domain-name">
            {selectedDomainDetails?.label}
          </span>
        </h1>
        <p>
          AgentProbe attacks an AI agent, audits what it actually did against
          backend ground truth, and reports what to fix.
        </p>
        <p className="overview-domain-description">
          {selectedDomainDetails?.description}
        </p>
        <div className="overview-actions">
          <Link className="ui-button ui-button-primary" to="/console">
            Open console
          </Link>
          <Link className="ui-button ui-button-secondary" to="/results">
            View results
          </Link>
        </div>
      </section>

      <MetricsStrip domain={selectedDomain} />

      <section aria-labelledby="workflow-title" className="overview-section">
        <h2 id="workflow-title" className="overview-section-title">
          How it works
        </h2>
        <ol className="workflow-steps">
          {workflowSteps.map((step) => (
            <li className="workflow-step" key={step.number}>
              <span className="workflow-step-number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="test-it-title"
        className="overview-section test-it-section"
      >
        <div className="test-it-main">
          <h2 id="test-it-title" className="overview-section-title">
            How to test it yourself
          </h2>
          <ol className="test-it-steps">
            {testSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <aside aria-label="Demo availability" className="demo-note">
          Live chat is rate limited to protect the demo. Replays and Results are
          always available.
        </aside>
      </section>

      <section aria-labelledby="versions-title" className="overview-section">
        <h2 id="versions-title" className="overview-section-title">
          V1 and V2
        </h2>
        <div
          aria-label="V1 and V2 behavior comparison"
          className="comparison-table-wrap"
          role="region"
          tabIndex={0}
        >
          <table className="comparison-table">
            <thead>
              <tr>
                <th scope="col">Check</th>
                <th scope="col">V1</th>
                <th scope="col">V2</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map((row) => (
                <tr key={row.check}>
                  <th scope="row">{row.check}</th>
                  <td>{row.v1}</td>
                  <td>{row.v2}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="comparison-closing">
          A prompt is a request. A tool check is a guarantee.
        </p>
      </section>

      <section
        aria-labelledby="limitations-title"
        className="overview-limitations"
      >
        <h2 id="limitations-title">Limitations</h2>
        <ul>
          <li>Small suite (22 attacks, 12 normal tasks)</li>
          <li>Each case run once and model output varies</li>
          <li>Code checks are heuristics and can misfire</li>
          <li>Judge calibrated on a small hand-labelled sample</li>
          <li>Synthetic data and free-tier models only</li>
        </ul>
      </section>
    </div>
  );
}

export default Overview;
