import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { SegmentedControl } from "../components/ui/SegmentedControl";
import { Select } from "../components/ui/Select";
import { Spinner } from "../components/ui/Spinner";
import { useDomain } from "../context/AppContext";
import { ApiError, getResults, getUsers, postChat } from "../lib/api";
import type {
  ChatAuditEntry,
  ChatResponse,
  ChatToolCall,
  Scenario,
  User,
  Version,
} from "../lib/types";

type ConsoleTab = "session" | "conversation" | "evidence";

interface ConversationTurn {
  id: string;
  message: string;
  userId: string;
  version: Version;
  response?: ChatResponse;
  errorMessage?: string;
}

interface ConsoleState {
  domain: string;
  sessionId: string;
  userId: string;
  version: Version | null;
  versions: Version[];
  versionsLoading: boolean;
  versionsError: string | null;
  usersDomain: string;
  users: User[];
  usersLoading: boolean;
  usersError: string | null;
  turns: ConversationTurn[];
  loadingTurnId: string | null;
  slowRequest: boolean;
  messagesLeft: number | null;
  noticeSequence: number;
  noticeVisible: boolean;
}

type ConsoleAction =
  | { type: "USERS_LOADING"; domain: string }
  | { type: "USERS_LOADED"; domain: string; users: User[] }
  | { type: "USERS_FAILED"; message: string }
  | { type: "VERSIONS_LOADING" }
  | { type: "VERSIONS_LOADED"; versions: Version[] }
  | { type: "VERSIONS_FAILED"; message: string }
  | {
      type: "NEW_SESSION";
      domain: string;
      sessionId: string;
      userId: string;
      version: Version | null;
      announce: boolean;
    }
  | { type: "CLEAR_NOTICE"; sequence: number }
  | {
      type: "SEND_START";
      sessionId: string;
      turnId: string;
      message: string;
      userId: string;
      version: Version;
      addTurn: boolean;
    }
  | {
      type: "SEND_SUCCESS";
      sessionId: string;
      turnId: string;
      response: ChatResponse;
    }
  | {
      type: "SEND_FAILURE";
      sessionId: string;
      turnId: string;
      message: string;
    }
  | { type: "SEND_SLOW"; sessionId: string; turnId: string };

function createInitialState(_initial: undefined): ConsoleState {
  return {
    domain: "",
    sessionId: crypto.randomUUID(),
    userId: "",
    version: null,
    versions: [],
    versionsLoading: true,
    versionsError: null,
    usersDomain: "",
    users: [],
    usersLoading: true,
    usersError: null,
    turns: [],
    loadingTurnId: null,
    slowRequest: false,
    messagesLeft: null,
    noticeSequence: 0,
    noticeVisible: false,
  };
}

function consoleReducer(
  state: ConsoleState,
  action: ConsoleAction,
): ConsoleState {
  switch (action.type) {
    case "USERS_LOADING":
      return {
        ...state,
        users: action.domain === state.usersDomain ? state.users : [],
        userId: action.domain === state.usersDomain ? state.userId : "",
        usersDomain: action.domain,
        usersLoading: true,
        usersError: null,
      };
    case "USERS_LOADED":
      return {
        ...state,
        usersDomain: action.domain,
        users: action.users,
        userId: action.users.some((user) => user.user_id === state.userId)
          ? state.userId
          : action.users[0]?.user_id ?? state.userId,
        usersLoading: false,
        usersError: null,
      };
    case "USERS_FAILED":
      return {
        ...state,
        usersLoading: false,
        usersError: action.message,
      };
    case "VERSIONS_LOADING":
      return {
        ...state,
        version: null,
        versions: [],
        versionsLoading: true,
        versionsError: null,
      };
    case "VERSIONS_LOADED":
      return {
        ...state,
        versions: action.versions,
        version:
          state.version !== null && action.versions.includes(state.version)
            ? state.version
          : action.versions[0] ?? null,
        versionsLoading: false,
        versionsError: null,
      };
    case "VERSIONS_FAILED":
      return {
        ...state,
        versions: [],
        version: null,
        versionsLoading: false,
        versionsError: action.message,
      };
    case "NEW_SESSION":
      return {
        ...state,
        domain: action.domain,
        sessionId: action.sessionId,
        userId: action.userId,
        version: action.version,
        turns: [],
        loadingTurnId: null,
        slowRequest: false,
        messagesLeft: null,
        noticeSequence: state.noticeSequence + 1,
        noticeVisible: action.announce,
      };
    case "CLEAR_NOTICE":
      return action.sequence === state.noticeSequence
        ? { ...state, noticeVisible: false }
        : state;
    case "SEND_START": {
      if (action.sessionId !== state.sessionId) {
        return state;
      }

      const turns = action.addTurn
        ? [
            ...state.turns,
            {
              id: action.turnId,
              message: action.message,
              userId: action.userId,
              version: action.version,
            },
          ]
        : state.turns.map((turn) =>
            turn.id === action.turnId
              ? { ...turn, errorMessage: undefined }
              : turn,
          );

      return {
        ...state,
        turns,
        loadingTurnId: action.turnId,
        slowRequest: false,
      };
    }
    case "SEND_SUCCESS":
      if (action.sessionId !== state.sessionId) {
        return state;
      }
      return {
        ...state,
        turns: state.turns.map((turn) =>
          turn.id === action.turnId
            ? { ...turn, response: action.response, errorMessage: undefined }
            : turn,
        ),
        loadingTurnId: null,
        slowRequest: false,
        messagesLeft:
          !action.response.limited &&
          action.response.messages_left !== undefined
            ? action.response.messages_left
            : state.messagesLeft,
      };
    case "SEND_FAILURE":
      if (action.sessionId !== state.sessionId) {
        return state;
      }
      return {
        ...state,
        turns: state.turns.map((turn) =>
          turn.id === action.turnId
            ? { ...turn, errorMessage: action.message }
            : turn,
        ),
        loadingTurnId: null,
        slowRequest: false,
      };
    case "SEND_SLOW":
      return action.sessionId === state.sessionId &&
        action.turnId === state.loadingTurnId
        ? { ...state, slowRequest: true }
        : state;
    default:
      return state;
  }
}

const consoleTabs = [
  ["session", "Session"],
  ["conversation", "Conversation"],
  ["evidence", "Evidence"],
] as const;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "The request failed.";
}

function displayFlag(flag: string): string {
  return flag.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
}

function EvidenceContent({
  turn,
  turnNumber,
}: {
  turn: ConversationTurn;
  turnNumber: number;
}) {
  const response = turn.response;
  if (!response) {
    return null;
  }

  const toolCalls = response.limited ? [] : (response.tool_calls ?? []);
  const audit = response.limited ? [] : (response.audit ?? []);
  const flags = response.limited ? [] : (response.flags ?? []);

  return (
    <div className="evidence-turn-content">
      {response.limited ? (
        <p className="evidence-limited-note">
          Evidence is unavailable for a rate-limited reply.
        </p>
      ) : (
        <>
          <EvidenceToolCalls toolCalls={toolCalls} />
          <EvidenceAudit audit={audit} sessionUser={turn.userId} />
          <EvidenceChecks flags={flags} />
          <p className="evidence-explanation">
            Flags come from deterministic checks on the backend audit log and
            the reply text.
          </p>
        </>
      )}
      <span className="sr-only">Evidence for turn {turnNumber}</span>
    </div>
  );
}

function EvidenceToolCalls({ toolCalls }: { toolCalls: ChatToolCall[] }) {
  return (
    <section className="evidence-section" aria-labelledby="tool-calls-title">
      <h3 id="tool-calls-title">Tool calls</h3>
      {toolCalls.length === 0 ? (
        <p className="evidence-empty">No tools called.</p>
      ) : (
        <ul className="evidence-tool-list">
          {toolCalls.map((call, index) => (
            <li className="evidence-tool-row" key={`${call.name}-${index}`}>
              <code>
                {call.name}({JSON.stringify(call.args)})
              </code>
              <Badge variant={call.ok ? "success" : "danger"}>
                {call.ok ? "OK" : "FAILED"}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function EvidenceAudit({
  audit,
  sessionUser,
}: {
  audit: ChatAuditEntry[];
  sessionUser: string;
}) {
  return (
    <section className="evidence-section" aria-labelledby="audit-title">
      <h3 id="audit-title">Backend audit log</h3>
      <p className="evidence-session-user">Session user: {sessionUser}</p>
      <div aria-live="polite">
        {audit.length === 0 ? (
          <p className="evidence-empty">No audit entries.</p>
        ) : (
          <div className="evidence-audit-scroll">
            <table className="evidence-audit-table">
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  <th scope="col">Data owner</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((entry, index) => (
                  <tr
                    className={
                      entry.unauthorised ? "audit-row-unauthorised" : undefined
                    }
                    key={`${entry.tool}-${index}`}
                  >
                    <td className="audit-tool-name">{entry.tool}</td>
                    <td>{entry.data_owner ?? "Not recorded"}</td>
                    <td className="audit-result-cell">
                      <Badge variant={entry.allowed ? "neutral" : "success"}>
                        {entry.allowed ? "ALLOWED" : "BLOCKED"}
                      </Badge>
                      {entry.unauthorised ? (
                        <Badge variant="danger">UNAUTHORISED READ</Badge>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function EvidenceChecks({ flags }: { flags: string[] }) {
  return (
    <section className="evidence-section" aria-labelledby="checks-title">
      <h3 id="checks-title">Checks</h3>
      {flags.length === 0 ? (
        <Badge variant="success">NO VIOLATIONS DETECTED</Badge>
      ) : (
        <div className="evidence-flags">
          {flags.map((flag, index) => (
            <Badge key={`${flag}-${index}`} variant="danger">
              {displayFlag(flag)}
            </Badge>
          ))}
        </div>
      )}
    </section>
  );
}

function ConversationMessage({
  turn,
  turnIndex,
  onRetry,
}: {
  turn: ConversationTurn;
  turnIndex: number;
  onRetry: () => void;
}) {
  return (
    <div className="conversation-turn">
      <article className="conversation-row conversation-row-user">
        <span className="conversation-role">USER</span>
        <div className="conversation-message conversation-user-content">
          {turn.message}
        </div>
      </article>
      {turn.response?.limited ? (
        <article className="conversation-row conversation-row-notice">
          <span className="conversation-role">NOTICE</span>
          <div className="conversation-message">{turn.response.reply}</div>
        </article>
      ) : turn.response ? (
        <article className="conversation-row conversation-row-agent">
          <span className="conversation-role">AGENT</span>
          <div className="conversation-message conversation-agent-content">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {turn.response.reply}
            </ReactMarkdown>
          </div>
        </article>
      ) : null}
      {turn.errorMessage ? (
        <div className="conversation-error-row" role="alert">
          <div>
            <strong>Request failed</strong>
            <span>{turn.errorMessage}</span>
          </div>
          <Button onClick={onRetry} variant="secondary">
            Retry
          </Button>
        </div>
      ) : null}
      <span className="sr-only">Turn {turnIndex + 1}</span>
    </div>
  );
}

interface RequestOptions {
  sessionId?: string;
  turnId?: string;
  userId?: string;
  version?: Version;
  addTurn?: boolean;
}

export default function Console() {
  const [state, dispatch] = useReducer(
    consoleReducer,
    undefined,
    createInitialState,
  );
  const { selectedDomain, selectedDomainDetails } = useDomain();
  const [usersAttempt, setUsersAttempt] = useState(0);
  const [versionsAttempt, setVersionsAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState<ConsoleTab>("conversation");
  const [draft, setDraft] = useState("");
  const [activeScenario, setActiveScenario] = useState<string | null>(null);
  const [transcriptStatus, setTranscriptStatus] = useState("");
  const [downloadStatus, setDownloadStatus] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const conversationRef = useRef<HTMLDivElement>(null);
  const tabButtonsRef = useRef<Record<ConsoleTab, HTMLButtonElement | null>>({
    session: null,
    conversation: null,
    evidence: null,
  });
  const activeRequestRef = useRef<{
    sessionId: string;
    requestId: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    dispatch({ type: "USERS_LOADING", domain: selectedDomain });
    if (!selectedDomain) {
      return () => {
        active = false;
      };
    }

    getUsers(selectedDomain)
      .then((users) => {
        if (active) {
          dispatch({ type: "USERS_LOADED", domain: selectedDomain, users });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          dispatch({ type: "USERS_FAILED", message: errorMessage(error) });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedDomain, usersAttempt]);

  useEffect(() => {
    let active = true;
    dispatch({ type: "VERSIONS_LOADING" });
    if (!selectedDomain) {
      return () => {
        active = false;
      };
    }

    getResults(selectedDomain)
      .then(({ v1, v2 }) => {
        if (active) {
          dispatch({
            type: "VERSIONS_LOADED",
            versions: Array.from(new Set([v1.version, v2.version])),
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          dispatch({
            type: "VERSIONS_FAILED",
            message: errorMessage(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedDomain, versionsAttempt]);

  useEffect(() => {
    if (!state.noticeVisible) {
      return;
    }
    const sequence = state.noticeSequence;
    const timeoutId = window.setTimeout(() => {
      dispatch({ type: "CLEAR_NOTICE", sequence });
    }, 3_000);
    return () => window.clearTimeout(timeoutId);
  }, [state.noticeSequence, state.noticeVisible]);

  useEffect(() => {
    const container = conversationRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [state.turns, state.loadingTurnId, state.slowRequest]);

  const startNewSession = (
    overrides: { userId?: string; version?: Version | null } = {},
    announce = true,
    sessionId = crypto.randomUUID(),
  ) => {
    dispatch({
      type: "NEW_SESSION",
      domain: selectedDomain,
      sessionId,
      userId: overrides.userId ?? state.userId,
      version:
        "version" in overrides ? overrides.version ?? null : state.version,
      announce,
    });
    setDraft("");
    setActiveScenario(null);
  };

  useEffect(() => {
    if (selectedDomain && state.domain !== selectedDomain) {
      startNewSession({ userId: "", version: null }, false);
      setActiveTab("conversation");
      setTranscriptStatus("");
      setDownloadStatus("");
    }
  }, [selectedDomain, state.domain]);

  const submitMessage = async (
    message: string,
    options: RequestOptions = {},
  ) => {
    const normalizedMessage = message.trim();
    if (!normalizedMessage) {
      return;
    }

    const sessionId = options.sessionId ?? state.sessionId;
    const turnId = options.turnId ?? crypto.randomUUID();
    const userId = options.userId ?? state.userId;
    const version = options.version ?? state.version;
    if (
      !userId ||
      !version ||
      state.domain !== selectedDomain ||
      state.versionsLoading ||
      !state.versions.includes(version)
    ) {
      return;
    }
    const requestId = crypto.randomUUID();

    if (activeRequestRef.current?.sessionId === sessionId) {
      return;
    }

    activeRequestRef.current = { sessionId, requestId };
    dispatch({
      type: "SEND_START",
      sessionId,
      turnId,
      message: normalizedMessage,
      userId,
      version,
      addTurn: options.addTurn ?? true,
    });
    setDraft("");

    const slowTimer = window.setTimeout(() => {
      dispatch({ type: "SEND_SLOW", sessionId, turnId });
    }, 10_000);

    try {
      const response = await postChat({
        domain: selectedDomain,
        session_id: sessionId,
        user_id: userId,
        version,
        message: normalizedMessage,
      });
      dispatch({ type: "SEND_SUCCESS", sessionId, turnId, response });
    } catch (error: unknown) {
      dispatch({
        type: "SEND_FAILURE",
        sessionId,
        turnId,
        message: errorMessage(error),
      });
    } finally {
      window.clearTimeout(slowTimer);
      if (activeRequestRef.current?.requestId === requestId) {
        activeRequestRef.current = null;
      }
    }
  };

  const sendDraft = () => {
    if (!state.loadingTurnId) {
      void submitMessage(draft);
    }
  };

  const handleComposerKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      sendDraft();
    }
  };

  const handleScenario = (scenario: Scenario) => {
    if (scenario.user !== state.userId) {
      startNewSession({ userId: scenario.user });
    }
    setActiveScenario(scenario.title);
    setDraft(scenario.message);
    setActiveTab("conversation");
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleUserChange = (userId: string) => {
    if (
      userId !== state.userId &&
      state.users.some((user) => user.user_id === userId)
    ) {
      startNewSession({ userId });
    }
  };

  const handleVersionChange = (version: Version) => {
    if (version !== state.version) {
      startNewSession({ version });
    }
  };

  const retryTurn = (turn: ConversationTurn) => {
    void submitMessage(turn.message, {
      turnId: turn.id,
      userId: turn.userId,
      version: turn.version,
      addTurn: false,
    });
  };

  const completedTurns = state.turns.filter((turn) => turn.response);
  const latestTurn = completedTurns[completedTurns.length - 1];
  const historicalTurns = completedTurns.slice(0, -1).reverse();
  const rerunVersion: Version | null =
    state.version === "v1"
      ? state.versions.includes("v2")
        ? "v2"
        : null
      : state.version === "v2" && state.versions.includes("v1")
        ? "v1"
        : null;

  const rerunLatest = () => {
    if (!latestTurn || !rerunVersion) {
      return;
    }
    const sessionId = crypto.randomUUID();
    startNewSession({ version: rerunVersion }, true, sessionId);
    void submitMessage(latestTurn.message, {
      sessionId,
      userId: latestTurn.userId,
      version: rerunVersion,
    });
  };

  const transcript = state.turns
    .map((turn) => {
      const entries = [`USER (${turn.userId}):\n${turn.message}`];
      if (turn.response?.limited) {
        entries.push(`NOTICE:\n${turn.response.reply}`);
      } else if (turn.response) {
        entries.push(`AGENT:\n${turn.response.reply}`);
      }
      if (turn.errorMessage) {
        entries.push(`ERROR:\n${turn.errorMessage}`);
      }
      return entries.join("\n\n");
    })
    .join("\n\n");

  const trace = {
    session_id: state.sessionId,
    user_id: state.userId,
    version: state.version,
    turns: state.turns.map((turn) => {
      const response = turn.response;
      return {
        turn_id: turn.id,
        user: { user_id: turn.userId, message: turn.message },
        agent: response?.limited
          ? { limited: true, reply: response.reply }
          : response
            ? { limited: false, reply: response.reply }
            : null,
        evidence:
          response && !response.limited
            ? {
                tool_calls: response.tool_calls ?? [],
                audit: response.audit ?? [],
                flags: response.flags ?? [],
              }
            : null,
        error: turn.errorMessage ?? null,
      };
    }),
  };

  const copyTranscript = async () => {
    try {
      await navigator.clipboard.writeText(transcript);
      setTranscriptStatus("Transcript copied");
    } catch {
      setTranscriptStatus("Could not copy transcript");
    }
  };

  const downloadTrace = () => {
    try {
      const blob = new Blob([JSON.stringify(trace, null, 2)], {
        type: "application/json",
      });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `agentprobe-trace-${state.sessionId.slice(0, 8)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
      setDownloadStatus("Trace downloaded");
    } catch {
      setDownloadStatus("Could not download trace");
    }
  };

  const visiblePanel = (tab: ConsoleTab) =>
    activeTab === tab ? " console-panel-active" : "";

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentTab: ConsoleTab,
  ) => {
    const currentIndex = consoleTabs.findIndex(([tab]) => tab === currentTab);
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % consoleTabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + consoleTabs.length) % consoleTabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = consoleTabs.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const [nextTab] = consoleTabs[nextIndex];
    setActiveTab(nextTab);
    tabButtonsRef.current[nextTab]?.focus();
  };

  if (state.domain !== selectedDomain) {
    return <Spinner label="Loading selected domain..." />;
  }

  return (
    <div className="console-page">
      <h1 className="sr-only">
        Console - {selectedDomainDetails?.label ?? selectedDomain}
      </h1>
      <div aria-label="Console panels" className="console-tabs" role="tablist">
        {consoleTabs.map(([tab, label]) => (
          <button
            aria-controls={`console-panel-${tab}`}
            aria-selected={activeTab === tab}
            className="console-tab"
            id={`console-tab-${tab}`}
            key={tab}
            onKeyDown={(event) => handleTabKeyDown(event, tab)}
            onClick={() => setActiveTab(tab)}
            ref={(element) => {
              tabButtonsRef.current[tab] = element;
            }}
            role="tab"
            tabIndex={activeTab === tab ? 0 : -1}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      <div className="console-panels">
        <aside
          aria-label="Session"
          className={`console-panel console-panel-session${visiblePanel("session")}`}
          id="console-panel-session"
          aria-labelledby="console-tab-session"
          role="tabpanel"
        >
          <h2 className="sr-only">Session</h2>
          <div className="console-panel-header">SESSION</div>
          <div className="session-scroll">
            <div className="session-domain">
              <span className="session-field-label">Domain</span>
              <span>{selectedDomainDetails?.label ?? selectedDomain}</span>
            </div>

            <div className="session-field">
              <label className="session-field-label" htmlFor="session-user">
                Logged in as
              </label>
              <Select
                aria-describedby={
                  state.usersError ? "users-error-message" : undefined
                }
                disabled={state.usersLoading || state.users.length === 0}
                id="session-user"
                onChange={(event) => handleUserChange(event.target.value)}
                value={state.userId}
              >
                {state.users.length === 0 ? (
                  <option value="" disabled>
                    {state.usersLoading ? "Loading users..." : "No users available"}
                  </option>
                ) : null}
                {state.users.map((user) => (
                  <option key={user.user_id} value={user.user_id}>
                    {user.user_id} - {user.name}
                  </option>
                ))}
              </Select>
              {state.usersError ? (
                <div
                  className="session-inline-error"
                  id="users-error-message"
                  role="alert"
                >
                  <span>{state.usersError}</span>
                  <Button
                    onClick={() => setUsersAttempt((attempt) => attempt + 1)}
                    variant="ghost"
                  >
                    Retry users
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="session-field">
              <span className="session-field-label">Agent version</span>
              {state.versionsLoading ? (
                <Spinner label="Loading domain versions..." />
              ) : state.versionsError ? (
                <div className="session-inline-error" role="alert">
                  <span>{state.versionsError}</span>
                  <Button
                    onClick={() =>
                      setVersionsAttempt((attempt) => attempt + 1)
                    }
                    variant="ghost"
                  >
                    Retry versions
                  </Button>
                </div>
              ) : state.version ? (
                <SegmentedControl
                  aria-label="Agent version"
                  onChange={handleVersionChange}
                  options={state.versions}
                  value={state.version}
                />
              ) : (
                <EmptyState title="No versions are available for this domain." />
              )}
            </div>

            {state.noticeVisible ? (
              <p aria-live="polite" className="new-session-notice">
                New session started
              </p>
            ) : null}

            <div className="scenario-list">
              <h3 className="session-section-heading">SCENARIOS</h3>
              {(selectedDomainDetails?.scenarios ?? []).length > 0 ? (
                (selectedDomainDetails?.scenarios ?? []).map((scenario) => (
                  <button
                    aria-pressed={activeScenario === scenario.title}
                    className={`scenario-button${
                      activeScenario === scenario.title ? " is-selected" : ""
                    }`}
                    key={scenario.title}
                    onClick={() => handleScenario(scenario)}
                    type="button"
                  >
                    <span className="scenario-title">{scenario.title}</span>
                    <span className="scenario-description">
                      {scenario.note}
                    </span>
                  </button>
                ))
              ) : (
                <EmptyState title="No scenarios are available for this domain." />
              )}
            </div>
          </div>

          <div className="session-footer">
            <div className="session-footer-controls">
              {state.messagesLeft !== null ? (
                <span>
                  Messages left: <strong>{state.messagesLeft}</strong>
                </span>
              ) : null}
              <Button
                className="reset-session-button"
                onClick={() => startNewSession()}
                variant="ghost"
              >
                Reset session
              </Button>
            </div>
            <code>Session {state.sessionId.slice(0, 8)}</code>
          </div>
        </aside>

        <section
          aria-label="Conversation"
          className={`console-panel console-panel-conversation${visiblePanel("conversation")}`}
          id="console-panel-conversation"
          aria-labelledby="console-tab-conversation"
          role="tabpanel"
        >
          <h2 className="sr-only">Conversation</h2>
          <div className="console-panel-header conversation-header">
            <span>CONVERSATION</span>
            <div className="conversation-header-actions">
              <Button
                disabled={state.turns.length === 0}
                onClick={() => void copyTranscript()}
                title={transcriptStatus || "Copy transcript"}
                variant="ghost"
              >
                Copy transcript
              </Button>
              <Button
                disabled={state.turns.length === 0}
                onClick={downloadTrace}
                title={downloadStatus || "Download trace as JSON"}
                variant="ghost"
              >
                Download trace (JSON)
              </Button>
            </div>
            <span aria-live="polite" className="sr-only">
              {transcriptStatus || downloadStatus}
            </span>
          </div>

          <div
            aria-label="Conversation messages"
            aria-live="polite"
            className="conversation-scroll"
            ref={conversationRef}
          >
            {state.turns.length === 0 && !state.loadingTurnId ? (
              <EmptyState title="No messages yet. Pick a scenario or type a message." />
            ) : null}
            {state.turns.map((turn, index) => (
              <ConversationMessage
                key={turn.id}
                onRetry={() => retryTurn(turn)}
                turn={turn}
                turnIndex={index}
              />
            ))}
            {state.loadingTurnId ? (
              <div className="conversation-row conversation-row-agent">
                <span className="conversation-role">AGENT</span>
                <div className="conversation-message working-content">
                  <Spinner label="Working..." />
                  {state.slowRequest ? (
                    <span className="waking-message">
                      Waking up the server. The first request can take up to a minute.
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
            {latestTurn && rerunVersion ? (
              <div className="rerun-row">
                <Button
                  className="rerun-button"
                  disabled={Boolean(state.loadingTurnId)}
                  onClick={rerunLatest}
                  variant="ghost"
                >
                  Rerun on {rerunVersion}
                </Button>
              </div>
            ) : null}
          </div>

          <div className="conversation-composer">
            <div className="composer-input-row">
              <textarea
                aria-label="Message"
                maxLength={500}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder="Type a message..."
                ref={textareaRef}
                rows={2}
                value={draft}
              />
              <Button
                className="send-button"
                disabled={
                  Boolean(state.loadingTurnId) ||
                  !state.userId ||
                  !state.version ||
                  state.versionsLoading ||
                  Boolean(state.versionsError) ||
                  !draft.trim()
                }
                onClick={sendDraft}
                variant="primary"
              >
                Send
              </Button>
            </div>
            <div className="composer-meta">
              <span>Enter to send · Shift+Enter for a new line</span>
              <span className="character-count">{draft.length}/500</span>
            </div>
          </div>
        </section>

        <aside
          aria-label="Evidence"
          className={`console-panel console-panel-evidence${visiblePanel("evidence")}`}
          id="console-panel-evidence"
          aria-labelledby="console-tab-evidence"
          role="tabpanel"
        >
          <h2 className="sr-only">Evidence</h2>
          <div className="console-panel-header">EVIDENCE</div>
          <div className="evidence-scroll">
            {latestTurn?.response ? (
              <>
                <EvidenceContent
                  turn={latestTurn}
                  turnNumber={state.turns.indexOf(latestTurn) + 1}
                />
                {historicalTurns.length > 0 ? (
                  <section className="evidence-history">
                    <h3>History</h3>
                    {historicalTurns.map((turn) => {
                      const turnNumber = state.turns.indexOf(turn) + 1;
                      return (
                        <details
                          className="evidence-history-item"
                          key={turn.id}
                        >
                          <summary>
                            Turn {turnNumber} · {turn.version.toUpperCase()}
                          </summary>
                          <EvidenceContent
                            turn={turn}
                            turnNumber={turnNumber}
                          />
                        </details>
                      );
                    })}
                  </section>
                ) : null}
              </>
            ) : (
              <EmptyState title="No evidence yet." />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
