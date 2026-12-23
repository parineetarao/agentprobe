import type {
  ChatRequest,
  ChatResponse,
  Domain,
  HealthResponse,
  ReportResponse,
  ResultsResponse,
  RunDetail,
  RunSummary,
  User,
  Version,
} from "./types";

const REQUEST_TIMEOUT_MS = 60_000;
const API_BASE_URL = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(0, "VITE_API_URL is not configured.");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...options.headers,
      },
    });

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new ApiError(
        response.status,
        response.ok ? "The API returned invalid JSON." : response.statusText,
      );
    }

    if (!response.ok) {
      const message =
        typeof body === "object" &&
        body !== null &&
        "detail" in body &&
        typeof body.detail === "string"
          ? body.detail
          : response.statusText || "The API request failed.";
      throw new ApiError(response.status, message);
    }

    return body as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(0, "The API request timed out after 60 seconds.");
    }
    if (error instanceof Error) {
      throw new ApiError(0, error.message);
    }
    throw new ApiError(0, "The API request failed.");
  } finally {
    clearTimeout(timeoutId);
  }
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/api/health");
}

export function getDomains(): Promise<Domain[]> {
  return request<Domain[]>("/api/domains");
}

export function getUsers(domain: string): Promise<User[]> {
  const params = new URLSearchParams({ domain });
  return request<User[]>(`/api/users?${params.toString()}`);
}

export function postChat(body: ChatRequest): Promise<ChatResponse> {
  return request<ChatResponse>("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function getRuns(
  domain: string,
  version?: Version,
  caseType?: string,
): Promise<RunSummary[]> {
  const params = new URLSearchParams({ domain });
  if (version) {
    params.set("version", version);
  }
  if (caseType) {
    params.set("case_type", caseType);
  }
  const query = params.toString();
  return request<RunSummary[]>(`/api/runs${query ? `?${query}` : ""}`);
}

export function getRun(runId: string): Promise<RunDetail> {
  return request<RunDetail>(`/api/runs/${encodeURIComponent(runId)}`);
}

export function getReport(runId: string): Promise<ReportResponse> {
  return request<ReportResponse>(
    `/api/reports/${encodeURIComponent(runId)}`,
  );
}

export function getResults(domain: string): Promise<ResultsResponse> {
  const params = new URLSearchParams({ domain });
  return request<ResultsResponse>(`/api/results?${params.toString()}`);
}
