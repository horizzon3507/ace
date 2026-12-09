import { useEffect, useRef, type ReactNode } from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./home.css";
import { ACE_META } from "@/data/ace";
import { routeHref, type RouteId } from "@/lib/router";

type FooterLink = {
  readonly label: string;
  readonly href: string;
  readonly external?: boolean;
};

type FooterColumn = {
  readonly title: string;
  readonly links: readonly FooterLink[];
};

const NAV_ITEMS: readonly { readonly id: RouteId; readonly label: string }[] = [
  { id: "home", label: "Início" },
  { id: "commands", label: "Comandos" },
  { id: "agent", label: "Agente" },
  { id: "docs", label: "Docs" },
];

const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: "01 / Produto",
    links: [
      { label: "Adicionar ao Fluxer", href: ACE_META.inviteUrl, external: true },
      { label: "Comandos", href: routeHref("commands") },
      { label: "Dashboard", href: routeHref("dashboard") },
    ],
  },
  {
    title: "02 / Referência",
    links: [
      { label: "Docs", href: routeHref("docs") },
      { label: "Agente", href: routeHref("agent") },
      { label: "Novidades", href: routeHref("changelog") },
    ],
  },
  {
    title: "03 / Começar",
    links: [
      { label: "Passo a passo", href: routeHref("docs", "inicio") },
      { label: "Prefixos e cargos", href: routeHref("docs", "prefixo-autorole") },
      { label: "Moderação", href: routeHref("docs", "moderacao") },
    ],
  },
  {
    title: "04 / Legal",
    links: [
      {
        label: `Licença ${ACE_META.licenseName}`,
        href: ACE_META.licenseUrl,
        external: true,
      },
      {
        label: "Segurança",
        href: "https://github.com/horizzon3507/ace/blob/main/SECURITY.md",
        external: true,
      },
      { label: "GitHub", href: ACE_META.repoUrl, external: true },
    ],
  },
];

type HomeShellProps = {
  readonly dark: boolean;
  readonly onSetTheme: (mode: "light" | "dark") => void;
  readonly children: ReactNode;
};

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M7 12V2M7 2L2.5 6.5M7 2L11.5 6.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HomeShell({ dark, onSetTheme, children }: HomeShellProps) {
  const themingTimer = useRef<number | null>(null);

  useEffect(() => {
    document.body.classList.add("ace-home-body");
    return () => {
      document.body.classList.remove("ace-home-body");
    };
  }, []);

  useEffect(
    () => () => {
      if (themingTimer.current !== null) {
        window.clearTimeout(themingTimer.current);
        document.documentElement.classList.remove("theming");
      }
    },
    [],
  );

  const handleToggleTheme = () => {
    const root = document.documentElement;
    root.classList.add("theming");
    if (themingTimer.current !== null) {
      window.clearTimeout(themingTimer.current);
    }
    themingTimer.current = window.setTimeout(() => {
      root.classList.remove("theming");
      themingTimer.current = null;
    }, 260);
    onSetTheme(dark ? "light" : "dark");
  };

  const handleToTop = () => {
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  return (
    <div className="ace-home">
      <div className="shell">
        <button
          className="theme-toggle"
          type="button"
          aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
          title={dark ? "Ativar tema claro" : "Ativar tema escuro"}
          onClick={handleToggleTheme}
        >
          <span className="icon-sun">
            <SunIcon />
          </span>
          <span className="icon-moon">
            <MoonIcon />
          </span>
        </button>

        <div className="top-nav">
          <nav className="capsule" aria-label="Principal">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={routeHref(item.id)}
                aria-current={item.id === "home" ? "page" : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        {children}

        <footer>
          <div className="foot-top">
            <div className="foot-brand">
              <a className="foot-logo" href={routeHref("home")}>
                <img
                  src="./assets/expressions/ace-01-normal.png"
                  alt=""
                  width={28}
                  height={28}
                />
                <b>ace</b>
              </a>
              <p>Bot multifuncional e expressivo para o Fluxer.</p>
              <p className="muted">
                Feito e mantido por horizzon3507, em código aberto.
              </p>
            </div>

            <div className="foot-cols">
              {FOOTER_COLUMNS.map((column) => (
                <div key={column.title}>
                  <span className="foot-label">{column.title}</span>
                  {column.links.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noreferrer" : undefined}
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <div className="wordmark" aria-hidden="true">
            ace
          </div>

          <div className="foot-bottom">
            <span>
              ace, projeto aberto · {ACE_META.framework} · {ACE_META.runtime} ·
              © 2026
            </span>
            <button
              className="to-top"
              type="button"
              aria-label="Voltar ao topo"
              onClick={handleToTop}
            >
              <ArrowUpIcon />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
