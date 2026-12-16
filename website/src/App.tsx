import { Suspense, lazy, useEffect, useState } from "react";
import type { DashboardHeaderSession } from "@/components/site-shell";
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
const ProjectPage = lazy(() =>
  import("@/pages/project-page").then((mod) => ({
    default: mod.ProjectPage,
  })),
);
const SecurityPage = lazy(() =>
  import("@/pages/security-page").then((mod) => ({
    default: mod.SecurityPage,
  })),
);
const UiTestsPage = lazy(() =>
  import("@/pages/uitests-page").then((mod) => ({
    default: mod.UiTestsPage,
  })),
);

function HomePageFallback() {
  return (
    <main id="conteudo" aria-busy="true" className="home-fallback">
      <div className="home-fallback-inner" aria-hidden="true">
        <span className="home-fallback-line home-fallback-line-lg" />
        <span className="home-fallback-line" />
        <span className="home-fallback-line home-fallback-line-sm" />
      </div>
    </main>
  );
}

const STORAGE_KEY = "color-scheme";

type ThemeMode = "system" | "light" | "dark";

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
  const { route, guard } = useRoute();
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
    const dashboard = document.querySelector<HTMLElement>(".dashboard-home-scope");
    if (dashboard) dashboard.dataset.switchingTheme = "true";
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
    if (!dashboard) return;
    void dashboard.offsetWidth;
    const frame = requestAnimationFrame(() => { delete dashboard.dataset.switchingTheme; });
    return () => {
      cancelAnimationFrame(frame);
      delete dashboard.dataset.switchingTheme;
    };
  }, [dark, themeMode]);

  useEffect(() => {
    if (route.page !== "home" || !route.anchor) return;
    const element = document.getElementById(route.anchor);
    if (!element) return;
    element.scrollIntoView({ behavior: "auto", block: "start" });
  }, [route]);

  const handleSetTheme = (next: "light" | "dark") => {
    setThemeMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      return;
    }
  };

  return (
    <HomeShell
      dark={dark}
      activePage={route.page}
      onSetTheme={handleSetTheme}
      dashboardSession={dashboardSession}
    >
      <Suspense fallback={<HomePageFallback />}>
        {route.page === "home" && <HomePage />}
        {route.page === "commands" && <CommandsPage />}
        {route.page === "project" && <ProjectPage />}
        {route.page === "security" && <SecurityPage />}
        {route.page === "agent" && <AgentPage />}
        {route.page === "dashboard" && (
          <DashboardPage hash={route.hash} guard={guard} onSessionChange={setDashboardSession} />
        )}
        {route.page === "docs" && <DocsPage slug={route.docSlug} />}
        {route.page === "changelog" && <ChangelogPage />}
        {route.page === "uitests" && <UiTestsPage />}
      </Suspense>
    </HomeShell>
  );
}
