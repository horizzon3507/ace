import { useEffect, useState } from "react";
import { SiteShell } from "@/components/site-shell";
import { useRoute } from "@/lib/router";
import { AgentPage } from "@/pages/agent-page";
import { ChangelogPage } from "@/pages/changelog-page";
import { CommandsPage } from "@/pages/commands-page";
import { DocsPage } from "@/pages/docs-page";
import { HomePage } from "@/pages/home-page";

type StoredScheme = "light" | "dark" | null;

const STORAGE_KEY = "color-scheme";

function readStoredScheme(): StoredScheme {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function getSystemDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function App() {
  const { route } = useRoute();
  const [storedScheme, setStoredScheme] = useState<StoredScheme>(() =>
    readStoredScheme(),
  );
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemDark());

  const dark = storedScheme ? storedScheme === "dark" : systemDark;

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setStoredScheme(readStoredScheme());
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
      meta.content = storedScheme ?? "light dark";
    }
  }, [dark, storedScheme]);

  const handleToggleTheme = () => {
    const nextDark = !dark;
    const nextScheme: StoredScheme =
      nextDark === getSystemDark() ? null : nextDark ? "dark" : "light";
    setStoredScheme(nextScheme);
    try {
      if (nextScheme) {
        window.localStorage.setItem(STORAGE_KEY, nextScheme);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Theme still applies in memory when storage is unavailable.
    }
  };

  return (
    <SiteShell
      route={route}
      dark={dark}
      onToggleTheme={handleToggleTheme}
    >
      {route.page === "home" && <HomePage />}
      {route.page === "commands" && <CommandsPage />}
      {route.page === "agent" && <AgentPage />}
      {route.page === "docs" && <DocsPage slug={route.docSlug} />}
      {route.page === "changelog" && <ChangelogPage />}
    </SiteShell>
  );
}
