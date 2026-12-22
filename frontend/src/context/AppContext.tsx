import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useState,
  type ReactNode,
} from "react";
import { getDomains } from "../lib/api";
import type { Domain } from "../lib/types";

export type Theme = "dark" | "light";
export type DomainId = string;

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

interface DomainContextValue {
  domains: Domain[];
  selectedDomain: DomainId;
  selectedDomainDetails: Domain | undefined;
  domainsLoading: boolean;
  domainsError: string | null;
  retryDomains: () => void;
  setSelectedDomain: (domainId: DomainId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const DomainContext = createContext<DomainContextValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem("agentprobe-theme") === "light" ? "light" : "dark",
  );
  const [domains, setDomains] = useState<Domain[]>([]);
  const [selectedDomain, setSelectedDomainState] = useState<DomainId>("");
  const [domainsLoading, setDomainsLoading] = useState(true);
  const [domainsError, setDomainsError] = useState<string | null>(null);
  const [domainAttempt, setDomainAttempt] = useState(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("agentprobe-theme", theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    setDomainsLoading(true);
    setDomainsError(null);
    getDomains()
      .then((loadedDomains) => {
        if (!active) {
          return;
        }
        const availableDomains = loadedDomains.filter(
          (domain) => domain.id !== "insurance",
        );
        setDomains(availableDomains);
        const savedDomain = localStorage.getItem("agentprobe-domain");
        const nextDomain =
          availableDomains.find((domain) => domain.id === savedDomain)?.id ??
          availableDomains[0]?.id ??
          "";
        setSelectedDomainState(nextDomain);
        if (nextDomain) {
          localStorage.setItem("agentprobe-domain", nextDomain);
        }
        setDomainsLoading(false);
      })
      .catch((error: unknown) => {
        if (active) {
          setDomainsError(
            error instanceof Error ? error.message : "The request failed.",
          );
          setDomainsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [domainAttempt]);

  const toggleTheme = () => {
    setTheme((currentTheme) => (currentTheme === "dark" ? "light" : "dark"));
  };

  const setSelectedDomain = useCallback(
    (domainId: DomainId) => {
      if (domains.some((domain) => domain.id === domainId)) {
        setSelectedDomainState(domainId);
        localStorage.setItem("agentprobe-domain", domainId);
      }
    },
    [domains],
  );
  const retryDomains = useCallback(() => {
    setDomainAttempt((attempt) => attempt + 1);
  }, []);
  const selectedDomainDetails = domains.find(
    (domain) => domain.id === selectedDomain,
  );

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <DomainContext.Provider
        value={{
          domains,
          selectedDomain,
          selectedDomainDetails,
          domainsLoading,
          domainsError,
          retryDomains,
          setSelectedDomain,
        }}
      >
        {children}
      </DomainContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within AppProviders.");
  }
  return context;
}

export function useDomain(): DomainContextValue {
  const context = useContext(DomainContext);
  if (!context) {
    throw new Error("useDomain must be used within AppProviders.");
  }
  return context;
}
