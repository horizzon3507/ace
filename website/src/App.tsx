import { useEffect, useState } from "react";
import { SiteShell } from "@/components/site-shell";
import { useRoute } from "@/lib/router";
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
      <HomePage />
    </SiteShell>
  );
}
