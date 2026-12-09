import { Suspense, lazy, useEffect, useState } from "react";
import {
  SiteShell,
  type DashboardHeaderSession,
  type ThemeMode,
} from "@/components/site-shell";
import { HomeShell } from "@/home/home-shell";
import { useRoute } from "@/lib/router";
import { HomePage } from "@/pages/home-page";

const AgentPage = lazy(() =>
  import("@/pages/agent-page").then((mod) => ({ default: mod.AgentPage })),
);
const ChangelogPage = lazy(() =>
  import("@/pages/changelog-page").then((mod) => ({
    default: mod.ChangelogPage,
  })),
);
const CommandsPage = lazy(() =>
  import("@/pages/commands-page").then((mod) => ({
    default: mod.CommandsPage,
  })),
);
const DashboardPage = lazy(() =>
  import("@/pages/dashboard-page").then((mod) => ({
    default: mod.DashboardPage,
  })),
);
const DocsPage = lazy(() =>
  import("@/pages/docs-page").then((mod) => ({ default: mod.DocsPage })),
);

function PageFallback() {
  return (
    <main
      aria-busy="true"
      className="mx-auto flex min-h-96 w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14"
    >
      <div className="flex flex-col gap-3">
        <div className="h-7 w-48 rounded-control bg-surface-2" />
        <div className="h-4 w-80 max-w-full rounded-control bg-surface-2" />
      </div>
      <div className="h-64 w-full rounded-sheet border border-line bg-surface" />
    </main>
  );
}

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

  const handleSetTheme = (next: "light" | "dark") => {
    setThemeMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      return;
    }
  };

  const page = (
    <Suspense fallback={<PageFallback />}>
      {route.page === "home" && <HomePage />}
      {route.page === "commands" && <CommandsPage />}
      {route.page === "agent" && <AgentPage />}
      {route.page === "dashboard" && (
        <DashboardPage onSessionChange={setDashboardSession} />
      )}
      {route.page === "docs" && <DocsPage slug={route.docSlug} />}
      {route.page === "changelog" && <ChangelogPage />}
    </Suspense>
  );

  if (route.page === "home") {
    return (
      <HomeShell dark={dark} onSetTheme={handleSetTheme}>
        {page}
      </HomeShell>
    );
  }

  return (
    <SiteShell
      route={route}
      themeMode={themeMode}
      onCycleTheme={handleCycleTheme}
      dashboardSession={dashboardSession}
    >
      {page}
    </SiteShell>
  );
}
