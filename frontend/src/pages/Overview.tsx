import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorState } from "../components/ui/ErrorState";
import { EmptyState } from "../components/ui/EmptyState";
import { useDomain } from "../context/AppContext";
import { getResults } from "../lib/api";
import type { ResultsResponse } from "../lib/types";

type ResultsState =
  | { status: "loading"; domain: string }
  | { status: "error"; domain: string; message: string }
  | { status: "loaded"; domain: string; data: ResultsResponse };

function MetricsStrip({ domain }: { domain: string }) {
  const [resultsState, setResultsState] = useState<ResultsState>({
    status: "loading",
    domain: "",
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setResultsState({ status: "loading", domain });

    getResults(domain)
      .then((data) => {
        if (active) {
          setResultsState({ status: "loaded", domain, data });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          const message =
            error instanceof Error ? error.message : "The request failed.";
          setResultsState({ status: "error", domain, message });
        }
      });

    return () => {
      active = false;
    };
  }, [attempt, domain]);

  if (resultsState.status === "loading" || resultsState.domain !== domain) {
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

  if (
    resultsState.data.v1.attack_runs +
      resultsState.data.v1.benign_runs +
      resultsState.data.v2.attack_runs +
      resultsState.data.v2.benign_runs ===
    0
  ) {
    return <EmptyState title="No recorded results are available for this domain." />;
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
  "Open the Console and choose a user and version.",
  "Select a scenario, or type your own message.",
  "Read the evidence panel to see what the agent actually did.",
  "Use the version selector to compare responses.",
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

    </div>
  );
}

export default Overview;
