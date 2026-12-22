import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { domains } from "../lib/domains";

export type Theme = "dark" | "light";
export type DomainId = typeof domains[number]["id"];
export type ActiveDomainId = Extract<
  (typeof domains)[number],
  { active: true }
>["id"];

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

interface DomainContextValue {
  selectedDomain: ActiveDomainId;
  setSelectedDomain: (domainId: ActiveDomainId) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const DomainContext = createContext<DomainContextValue | null>(null);

export function AppProviders({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem("agentprobe-theme") === "light" ? "light" : "dark",
  );
  const [selectedDomain, setSelectedDomain] =
    useState<ActiveDomainId>("brokerage");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("agentprobe-theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((currentTheme) => (currentTheme === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      <DomainContext.Provider value={{ selectedDomain, setSelectedDomain }}>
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
