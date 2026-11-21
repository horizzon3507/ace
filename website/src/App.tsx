import { useEffect, useState } from "react";
import { SiteShell } from "@/components/site-shell";
import { useRoute } from "@/lib/router";
import { AgentPage } from "@/pages/agent-page";
import { ChangelogPage } from "@/pages/changelog-page";
import { CommandsPage } from "@/pages/commands-page";
import { DocsPage } from "@/pages/docs-page";
import { HomePage } from "@/pages/home-page";

export function App() {
  const { route } = useRoute();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
  }, [dark]);

  return (
    <SiteShell
      route={route}
      dark={dark}
      onToggleTheme={() => setDark((prev) => !prev)}
    >
      {route.page === "home" && <HomePage />}
      {route.page === "commands" && <CommandsPage />}
      {route.page === "agent" && <AgentPage />}
      {route.page === "docs" && <DocsPage slug={route.docSlug} />}
      {route.page === "changelog" && <ChangelogPage />}
    </SiteShell>
  );
}
