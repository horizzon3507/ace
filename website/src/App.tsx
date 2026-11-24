import { useEffect, useState } from "react";
import {
  SiteShell,
  type DashboardHeaderSession,
  type ThemeMode,
} from "@/components/site-shell";
import { useRoute } from "@/lib/router";
import { AgentPage } from "@/pages/agent-page";
import { ChangelogPage } from "@/pages/changelog-page";
import { CommandsPage } from "@/pages/commands-page";
import { DashboardPage } from "@/pages/dashboard-page";
import { DocsPage } from "@/pages/docs-page";
import { HomePage } from "@/pages/home-page";

const STORAGE_KEY = "color-scheme";

function readThemeMode(): ThemeMode {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function getSystemDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function App() {
  const { route } = useRoute();
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readThemeMode());
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemDark());
  const [dashboardSession, setDashboardSession] =
    useState<DashboardHeaderSession | null>(null);

  const dark = themeMode === "system" ? systemDark : themeMode === "dark";

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setThemeMode(readThemeMode());
      }
    };
    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="color-scheme"]',
    );
    if (meta) {
      meta.content = themeMode === "system" ? "light dark" : themeMode;
    }
  }, [dark, themeMode]);

  const handleCycleTheme = () => {
    const osDark = getSystemDark();
    const nextMode: ThemeMode =
      themeMode === "system"
        ? osDark
          ? "light"
          : "dark"
        : (themeMode === "dark" && !osDark) || (themeMode === "light" && osDark)
          ? osDark
            ? "dark"
            : "light"
          : "system";

    setThemeMode(nextMode);
    try {
      if (nextMode === "system") {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, nextMode);
      }
    } catch {
      return;
    }
  };

  return (
    <SiteShell
      route={route}
      themeMode={themeMode}
      onCycleTheme={handleCycleTheme}
      dashboardSession={dashboardSession}
    >
      {route.page === "home" && <HomePage />}
      {route.page === "commands" && <CommandsPage />}
      {route.page === "agent" && <AgentPage />}
      {route.page === "dashboard" && (
        <DashboardPage onSessionChange={setDashboardSession} />
      )}
      {route.page === "docs" && <DocsPage slug={route.docSlug} />}
      {route.page === "changelog" && <ChangelogPage />}
    </SiteShell>
  );
}
