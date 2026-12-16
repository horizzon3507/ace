import { Suspense, lazy, useEffect, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import type { DashboardHeaderSession } from "@/lib/dashboard-session";
import { HomeShell } from "@/home/home-shell";
import { PageSkeleton } from "@/home/page-skeleton";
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
  const { route, guard, exitDocs } = useRoute();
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

  useLayoutEffect(() => {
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

  const applyTheme = (next: "light" | "dark") => {
    setThemeMode(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // sem storage: o tema vale só nesta aba
    }
  };

  const handleSetTheme = (
    next: "light" | "dark",
    origin?: { readonly x: number; readonly y: number },
  ) => {
    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => {
        ready: Promise<void>;
      };
    };
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced || typeof doc.startViewTransition !== "function") {
      applyTheme(next);
      return;
    }
    if (origin) {
      const root = document.documentElement;
      root.style.setProperty("--theme-x", `${origin.x}px`);
      root.style.setProperty("--theme-y", `${origin.y}px`);
    }
    const transition = doc.startViewTransition(() => {
      flushSync(() => applyTheme(next));
    });
    void transition.ready.catch(() => {});
  };

  return (
    <HomeShell
      dark={dark}
      activePage={route.page}
      docSlug={route.page === "docs" ? route.docSlug : undefined}
      onDocsExit={exitDocs}
      onSetTheme={handleSetTheme}
      dashboardSession={dashboardSession}
    >
      <Suspense fallback={<PageSkeleton page={route.page} />}>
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
