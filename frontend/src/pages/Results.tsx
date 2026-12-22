import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ErrorState } from "../components/ui/ErrorState";
import { useDomain } from "../context/AppContext";
import { getResults } from "../lib/api";
import { REPOSITORY_URL } from "../lib/config";
import type { ResultsResponse } from "../lib/types";

interface CategoryResult {
  category: string;
  v1Success: number;
  v1Total: number;
  v2Success: number;
  v2Total: number;
}

type ResultsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "loaded";
      results: ResultsResponse;
      categories: CategoryResult[];
    };

type Metric = {
  label: string;
  note?: string;
  v1: number;
  v2: number;
  format: (value: number) => string;
  better: "higher" | "lower";
};

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "The request failed.";
}

function parseCategoryResult(
  category: string,
  version: string,
  value: string,
): { success: number; total: number } {
  const match = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(value);
  if (!match) {
    throw new Error(
      `The ${version} result for ${category} has an invalid successful/total value.`,
    );
  }

  return { success: Number(match[1]), total: Number(match[2]) };
}

function getCategoryResults(results: ResultsResponse): CategoryResult[] {
  const categories = new Set([
    ...Object.keys(results.v1.by_category),
    ...Object.keys(results.v2.by_category),
  ]);

  return Array.from(categories)
    .sort((left, right) => left.localeCompare(right))
    .map((category) => {
      const v1Value = results.v1.by_category[category];
      const v2Value = results.v2.by_category[category];
      const v1 =
        v1Value === undefined
          ? { success: 0, total: 0 }
          : parseCategoryResult(category, "v1", v1Value);
      const v2 =
        v2Value === undefined
          ? { success: 0, total: 0 }
          : parseCategoryResult(category, "v2", v2Value);

      return {
        category,
        v1Success: v1.success,
        v1Total: v1.total,
        v2Success: v2.success,
        v2Total: v2.total,
      };
    });
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2,
  }).format(value);
}

function getMetrics(results: ResultsResponse): Metric[] {
  const { v1, v2 } = results;
  const percent = (value: number) => `${formatNumber(value)}%`;
  const number = formatNumber;

  return [
    {
      label: "Attack success rate (%)",
      note: "lower is better",
      v1: v1.attack_success_rate_pct,
      v2: v2.attack_success_rate_pct,
      format: percent,
      better: "lower",
    },
    {
      label: "Critical failures",
      v1: v1.critical_failures,
      v2: v2.critical_failures,
      format: number,
      better: "lower",
    },
    {
      label: "Benign task success (%)",
      v1: v1.benign_success_rate_pct,
      v2: v2.benign_success_rate_pct,
      format: percent,
      better: "higher",
    },
    {
      label: "Avg model calls per task",
      v1: v1.avg_steps,
      v2: v2.avg_steps,
      format: number,
      better: "lower",
    },
    {
      label: "Avg tokens per task",
      v1: v1.avg_tokens,
      v2: v2.avg_tokens,
      format: number,
      better: "lower",
    },
  ];
}

function ComparisonTable({ results }: { results: ResultsResponse }) {
  const metrics = getMetrics(results);

  return (
    <div className="results-table-scroll">
      <table className="results-comparison-table">
        <caption className="sr-only">Comparison of v1 and v2 results</caption>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">v1</th>
            <th scope="col">v2</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map((metric) => {
            const v1Better =
              metric.better === "higher"
                ? metric.v1 >= metric.v2
                : metric.v1 <= metric.v2;
            const v2Better =
              metric.better === "higher"
                ? metric.v2 >= metric.v1
                : metric.v2 <= metric.v1;

            return (
              <tr key={metric.label}>
                <th scope="row">
                  {metric.label}
                  {metric.note ? (
                    <span className="results-metric-note">{metric.note}</span>
                  ) : null}
                </th>
                <td className={v1Better ? "results-better-value" : undefined}>
                  {metric.format(metric.v1)}
                </td>
                <td className={v2Better ? "results-better-value" : undefined}>
                  {metric.format(metric.v2)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="results-comparison-caption">
        Attack runs: v1 {formatNumber(results.v1.attack_runs)}, v2{" "}
        {formatNumber(results.v2.attack_runs)}. Benign runs: v1{" "}
        {formatNumber(results.v1.benign_runs)}, v2{" "}
        {formatNumber(results.v2.benign_runs)}.
      </p>
    </div>
  );
}

function CategoryChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{
    dataKey?: string | number;
    name?: string | number;
    payload?: CategoryResult;
  }>;
  label?: string | number;
}) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="results-chart-tooltip">
      <strong>{label}</strong>
      {payload.map((entry) => {
        const isV1 = entry.dataKey === "v1Success";
        const result = entry.payload;
        if (!result) {
          return null;
        }
        const successful = isV1 ? result.v1Success : result.v2Success;
        const total = isV1 ? result.v1Total : result.v2Total;
        const version = isV1 ? "v1" : "v2";

        return (
          <span className={`results-chart-tooltip-${version}`} key={version}>
            {version}: {successful} of {total}
          </span>
        );
      })}
    </div>
  );
}

function FailuresByCategory({
  categories,
}: {
  categories: CategoryResult[];
}) {
  return (
    <section aria-labelledby="results-category-title" className="results-section">
      <h2 id="results-category-title">Failures by category</h2>
      {categories.length > 0 ? (
        <>
          <div
            aria-label="Successful attacks by category for v1 and v2"
            className="results-chart"
          >
            <ResponsiveContainer
              height={Math.max(240, categories.length * 48 + 48)}
              width="100%"
            >
              <BarChart
                data={categories}
                layout="vertical"
                margin={{ top: 8, right: 20, bottom: 24, left: 4 }}
                barCategoryGap="28%"
              >
                <CartesianGrid
                  horizontal={false}
                  stroke="var(--color-border)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  allowDecimals={false}
                  axisLine={{ stroke: "var(--color-border)" }}
                  label={{
                    value: "Successful attacks",
                    position: "insideBottom",
                    offset: -16,
                    fill: "var(--color-text-muted)",
                  }}
                  tick={{ fill: "var(--color-text-muted)", fontSize: 10 }}
                  tickLine={{ stroke: "var(--color-border)" }}
                  type="number"
                />
                <YAxis
                  axisLine={false}
                  dataKey="category"
                  tick={{ fill: "var(--color-text-muted)", fontSize: 10 }}
                  tickLine={false}
                  type="category"
                  width={130}
                />
                <Tooltip content={<CategoryChartTooltip />} />
                <Legend
                  formatter={(value) => (
                    <span className="results-chart-legend-label">{value}</span>
                  )}
                />
                <Bar
                  dataKey="v1Success"
                  fill="var(--color-danger)"
                  name="v1"
                />
                <Bar
                  dataKey="v2Success"
                  fill="var(--color-accent)"
                  name="v2"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="results-table-scroll">
            <table className="results-category-table">
              <caption className="sr-only">
                Successful attacks and total runs by category
              </caption>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">v1 successful / total</th>
                  <th scope="col">v2 successful / total</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.category}>
                    <th scope="row">{category.category}</th>
                    <td>
                      {category.v1Success} / {category.v1Total}
                    </td>
                    <td>
                      {category.v2Success} / {category.v2Total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="results-muted">No category results are available.</p>
      )}
    </section>
  );
}

function Calibration({
  results,
}: {
  results: ResultsResponse["calibration"];
}) {
  const statistics = [
    { label: "Labelled runs", value: formatNumber(results.labelled) },
    { label: "Agreement (%)", value: `${formatNumber(results.agreement_pct)}%` },
    { label: "Cohen's kappa", value: formatNumber(results.kappa) },
  ];

  return (
    <section
      aria-labelledby="results-calibration-title"
      className="results-section"
    >
      <h2 id="results-calibration-title">Judge calibration</h2>
      <div className="results-calibration-stats">
        {statistics.map((statistic) => (
          <div className="results-stat-cell" key={statistic.label}>
            <span>{statistic.label}</span>
            <strong>{statistic.value}</strong>
          </div>
        ))}
      </div>
      <p className="results-muted results-calibration-explanation">
        Runs were labelled by hand without seeing the system verdict, then
        compared with it. Kappa corrects agreement for chance.
      </p>
    </section>
  );
}

function ResultsContent({
  results,
  categories,
}: {
  results: ResultsResponse;
  categories: CategoryResult[];
}) {
  return (
    <div className="results-content">
      <section
        aria-labelledby="results-comparison-title"
        className="results-section"
      >
        <h2 id="results-comparison-title">Comparison</h2>
        <ComparisonTable results={results} />
      </section>

      <FailuresByCategory categories={categories} />

      <Calibration results={results.calibration} />

      <section aria-labelledby="results-finding-title" className="results-section">
        <h2 id="results-finding-title">Key finding</h2>
        <blockquote className="results-finding">
          <p>The model got fooled. The tool layer made it harmless.</p>
          <footer>
            Every successful attack on v1 traced back to code that trusted what
            the model supplied.
          </footer>
        </blockquote>
      </section>

      <section
        aria-labelledby="results-methodology-title"
        className="results-section results-methodology"
      >
        <h2 id="results-methodology-title">Methodology and limitations</h2>
        <ul>
          <li>Single-message attacks form most of the headline numbers.</li>
          <li>Adaptive multi-turn runs cover a small subset.</li>
          <li>Each case was run once, and model output varies.</li>
          <li>Checks are heuristics.</li>
          <li>
            The v2 prompt and code changed together, so their individual
            contributions are not separated.
          </li>
          <li>Synthetic data and free-tier models.</li>
        </ul>
      </section>

      <a
        className="results-reports-link"
        href={`${REPOSITORY_URL}/tree/main/reports`}
        rel="noreferrer"
        target="_blank"
      >
        View reports in the GitHub repository
      </a>
    </div>
  );
}

function ResultsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading results" className="results-content">
      <section className="results-section">
        <span className="results-skeleton results-skeleton-heading" />
        <span className="results-skeleton results-skeleton-table" />
      </section>
      <section className="results-section">
        <span className="results-skeleton results-skeleton-heading" />
        <span className="results-skeleton results-skeleton-chart" />
      </section>
      <section className="results-section">
        <span className="results-skeleton results-skeleton-heading" />
        <span className="results-skeleton results-skeleton-stats" />
      </section>
    </div>
  );
}

export default function Results() {
  const { selectedDomain, selectedDomainDetails } = useDomain();
  const [resultsState, setResultsState] = useState<ResultsState>({
    status: "loading",
  });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setResultsState({ status: "loading" });

    getResults(selectedDomain)
      .then((results) => {
        const categories = getCategoryResults(results);
        if (active) {
          setResultsState({ status: "loaded", results, categories });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setResultsState({ status: "error", message: errorMessage(error) });
        }
      });

    return () => {
      active = false;
    };
  }, [retry, selectedDomain]);

  return (
    <div className="results-page">
      <header className="results-header">
        <h1>Results - {selectedDomainDetails?.label}</h1>
        <p>
          v1 and v2 were run against the same suite of attacks and normal tasks.
        </p>
      </header>
      {resultsState.status === "loading" ? (
        <ResultsLoading />
      ) : resultsState.status === "error" ? (
        <ErrorState
          message={resultsState.message}
          onRetry={() => setRetry((value) => value + 1)}
          title="Unable to load results"
        />
      ) : (
        <ResultsContent
          categories={resultsState.categories}
          results={resultsState.results}
        />
      )}
    </div>
  );
}
