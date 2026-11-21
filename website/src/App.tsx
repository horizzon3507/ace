import { useEffect, useState } from "react";
import { SiteShell } from "@/components/site-shell";
import { useRoute } from "@/lib/router";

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
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6">
        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg">
          Ace
        </h1>
        <p className="max-w-prose text-base text-fg-2">
          Bot multifuncional para o Fluxer.
        </p>
      </main>
    </SiteShell>
  );
}
