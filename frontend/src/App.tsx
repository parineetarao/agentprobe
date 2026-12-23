import { lazy, Suspense, useEffect, useState } from "react";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { Menu, Moon, ShieldCheck, Sun, X } from "lucide-react";
import { AppProviders, useDomain, useTheme } from "./context/AppContext";
import { REPOSITORY_URL } from "./lib/config";
import { getHealth } from "./lib/api";
import { Button } from "./components/ui/Button";
import { EmptyState } from "./components/ui/EmptyState";
import { ErrorState } from "./components/ui/ErrorState";
import { Select } from "./components/ui/Select";
import { Spinner } from "./components/ui/Spinner";
import Overview from "./pages/Overview";
import Console from "./pages/Console";
import Replays from "./pages/Replays";

const Results = lazy(() => import("./pages/Results"));
type ApiStatusState = "checking" | "connected" | "unreachable";

const pageMetadata: Record<string, { title: string; description: string }> = {
  "/": {
    title: "AgentProbe - Overview",
    description:
      "AgentProbe evaluates AI agents against adversarial attacks and normal tasks.",
  },
  "/console": {
    title: "AgentProbe - Console",
    description:
      "Test the AgentProbe support agent and inspect its conversation and evidence.",
  },
  "/replays": {
    title: "AgentProbe - Replays",
    description:
      "Review recorded AgentProbe runs, transcripts, verdicts, and audit evidence.",
  },
  "/results": {
    title: "AgentProbe - Results",
    description:
      "Compare AgentProbe attack resistance, benign task performance, and judge calibration.",
  },
};

function ApiStatus() {
  const [status, setStatus] = useState<ApiStatusState>("checking");
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let active = true;
    const slowTimer = window.setTimeout(() => {
      if (active) {
        setSlow(true);
      }
    }, 3_000);

    getHealth()
      .then(() => {
        if (active) {
          setStatus("connected");
          setSlow(false);
        }
      })
      .catch(() => {
        if (active) {
          setStatus("unreachable");
          setSlow(false);
        }
      })
      .finally(() => window.clearTimeout(slowTimer));

    return () => {
      active = false;
      window.clearTimeout(slowTimer);
    };
  }, []);

  const label =
    status === "connected"
      ? "API connected"
      : status === "unreachable"
        ? "API unavailable"
        : slow
          ? "Waking up the server. The first load can take up to a minute."
          : "Connecting to the server";

  return (
    <div
      aria-label={label}
      className={`api-status api-status-${status}`}
      role="status"
      title={label}
    >
      <span aria-hidden="true" className="api-status-dot" />
      <span className="api-status-label">{label}</span>
    </div>
  );
}

function AppHeader() {
  const {
    domains,
    domainsLoading,
    selectedDomain,
    setSelectedDomain,
  } = useDomain();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="app-header">
      <div className="topbar">
        <Link aria-label="AgentProbe overview" className="app-brand" to="/">
          <ShieldCheck aria-hidden="true" size={18} strokeWidth={2} />
          <span>AgentProbe</span>
        </Link>

        <nav
          aria-label="Main navigation"
          className={`topbar-nav${menuOpen ? " is-open" : ""}`}
          id="main-navigation"
        >
          <NavLink
            className={({ isActive }) =>
              `topbar-link${isActive ? " is-active" : ""}`
            }
            onClick={closeMenu}
            to="/"
          >
            Overview
          </NavLink>
          <NavLink
            className={({ isActive }) =>
              `topbar-link${isActive ? " is-active" : ""}`
            }
            onClick={closeMenu}
            to="/console"
          >
            Console
          </NavLink>
          <NavLink
            className={({ isActive }) =>
              `topbar-link${isActive ? " is-active" : ""}`
            }
            onClick={closeMenu}
            to="/replays"
          >
            Replays
          </NavLink>
          <NavLink
            className={({ isActive }) =>
              `topbar-link${isActive ? " is-active" : ""}`
            }
            onClick={closeMenu}
            to="/results"
          >
            Results
          </NavLink>
          <a
            className="topbar-link"
            href={REPOSITORY_URL}
            onClick={closeMenu}
            rel="noreferrer"
            target="_blank"
          >
            Code
          </a>
        </nav>

        <div className="topbar-actions">
          <ApiStatus />
          <Select
            aria-label="Domain"
            className="domain-select"
            disabled={domainsLoading || domains.length === 0}
            onChange={(event) => {
              setSelectedDomain(event.target.value);
            }}
            value={selectedDomain || ""}
          >
            {domainsLoading ? <option value="">Loading domains...</option> : null}
            {domains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.label}
              </option>
            ))}
          </Select>
          <Button
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="icon-button theme-toggle"
            onClick={toggleTheme}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            variant="ghost"
          >
            {theme === "dark" ? (
              <Sun aria-hidden="true" size={16} />
            ) : (
              <Moon aria-hidden="true" size={16} />
            )}
          </Button>
          <Button
            aria-controls="main-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="icon-button menu-toggle"
            onClick={() => setMenuOpen((open) => !open)}
            variant="ghost"
          >
            {menuOpen ? (
              <X aria-hidden="true" size={17} />
            ) : (
              <Menu aria-hidden="true" size={17} />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}

function AppShell() {
  const location = useLocation();
  const {
    domains,
    domainsError,
    domainsLoading,
    retryDomains,
  } = useDomain();
  const [domainsSlow, setDomainsSlow] = useState(false);
  const isConsole = location.pathname === "/console";
  const isReplays = location.pathname === "/replays";

  useEffect(() => {
    if (!domainsLoading) {
      setDomainsSlow(false);
      return;
    }

    const timer = window.setTimeout(() => setDomainsSlow(true), 3_000);
    return () => window.clearTimeout(timer);
  }, [domainsLoading]);

  useEffect(() => {
    const metadata = pageMetadata[location.pathname] ?? {
      title: "AgentProbe - Not found",
      description: "The requested AgentProbe page could not be found.",
    };
    document.title = metadata.title;
    const description = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    if (description) {
      description.content = metadata.description;
    }
  }, [location.pathname]);

  return (
    <div
      className={`app-shell${isConsole ? " app-shell-console" : ""}${
        isReplays ? " app-shell-replays" : ""
      }`}
    >
      <AppHeader />
      <main
        className={`app-main${isConsole ? " app-main-console" : ""}${
          isReplays ? " app-main-replays" : ""
        }`}
      >
        {domainsLoading ? (
          <Spinner
            label={
              domainsSlow
                ? "Waking up the server. The first load can take up to a minute."
                : "Loading domains..."
            }
          />
        ) : domainsError ? (
          <ErrorState
            message={domainsError}
            onRetry={retryDomains}
            title="Unable to load domains"
          />
        ) : domains.length === 0 ? (
          <EmptyState title="No domains are available from the API." />
        ) : (
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/console" element={<Console />} />
            <Route path="/replays" element={<Replays />} />
            <Route
              path="/results"
              element={
                <Suspense
                  fallback={
                    <div className="results-route-loading">
                      <Spinner label="Loading Results page..." />
                    </div>
                  }
                >
                  <Results />
                </Suspense>
              }
            />
            <Route
              path="*"
              element={<h1 className="page-placeholder">Not found</h1>}
            />
          </Routes>
        )}
      </main>
      <footer className="app-footer">
        <span>All users, orders and identifiers in this product are synthetic.</span>
        <a href={REPOSITORY_URL} rel="noreferrer" target="_blank">
          parineetarao/agentprobe
        </a>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AppProviders>
        <AppShell />
      </AppProviders>
    </BrowserRouter>
  );
}
