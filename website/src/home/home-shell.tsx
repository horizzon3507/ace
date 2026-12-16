import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./home.css";
import "./dashboard.css";
import type { DashboardHeaderSession } from "@/components/site-shell";
import { ACE_META } from "@/data/ace";
import { routeHref, type RouteId } from "@/lib/router";
import { HomeThemeContext } from "./home-theme";

type HomeShellProps = {
  readonly dark: boolean;
  readonly activePage?: RouteId;
  readonly onSetTheme: (mode: "light" | "dark") => void;
  readonly dashboardSession?: DashboardHeaderSession | null;
  readonly children: ReactNode;
};

const NAV_ITEMS: readonly { readonly id: RouteId; readonly label: string }[] = [
  { id: "commands", label: "Comandos" },
  { id: "agent", label: "Agente" },
  { id: "docs", label: "Docs" },
  { id: "dashboard", label: "Dashboard" },
];

const FOOTER_COLUMNS: readonly {
  readonly index: string;
  readonly title: string;
  readonly links: readonly {
    readonly label: string;
    readonly href: string;
    readonly external?: boolean;
  }[];
}[] = [
  {
    index: "01",
    title: "PRODUTO",
    links: [
      { label: "Comandos", href: routeHref("commands") },
      { label: "Agente de IA", href: routeHref("agent") },
      { label: "Dashboard", href: routeHref("dashboard") },
      { label: "Novidades", href: routeHref("changelog") },
    ],
  },
  {
    index: "02",
    title: "REFERÊNCIA",
    links: [
      { label: "Documentação", href: routeHref("docs") },
      { label: "Guia de início", href: routeHref("docs", "inicio") },
      { label: "Recursos", href: "#recursos" },
      { label: "Perguntas", href: "#duvidas" },
    ],
  },
  {
    index: "03",
    title: "COMEÇAR",
    links: [
      { label: "Adicionar ao Fluxer", href: ACE_META.inviteUrl, external: true },
      { label: "Demonstração", href: "#demonstracao" },
    ],
  },
  {
    index: "04",
    title: "PROJETO",
    links: [
      { label: "Projeto", href: routeHref("project") },
      { label: "Segurança", href: routeHref("security") },
      { label: "GitHub", href: ACE_META.repoUrl, external: true },
      {
        label: `Licença ${ACE_META.licenseName}`,
        href: ACE_META.licenseUrl,
        external: true,
      },
    ],
  },
];


function sessionInitials(username: string): string {
  return (
    username
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => Array.from(part)[0]?.toLocaleUpperCase() ?? "")
      .join("") || "A"
  );
}

type SessionAvatarProps = {
  readonly session: DashboardHeaderSession;
};

function SessionAvatar({ session }: SessionAvatarProps) {
  return (
    <span className="nav-avatar" aria-hidden="true">
      {session.avatarUrl ? (
        <img src={session.avatarUrl} alt="" width={24} height={24} />
      ) : (
        sessionInitials(session.username)
      )}
    </span>
  );
}

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle
        cx="8"
        cy="8"
        r="3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 1.5v1.25M8 13.25v1.25M1.5 8h1.25M13.25 8h1.25M3.4 3.4l.9.9M11.7 11.7l.9.9M12.6 3.4l-.9.9M4.3 11.7l-.9.9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M13.5 9.8A5.75 5.75 0 0 1 6.2 2.5a5.75 5.75 0 1 0 7.3 7.3Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 13V3M8 3 3.5 7.5M8 3l4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MenuIcon({ open }: { readonly open: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {open ? (
        <path
          d="M3.5 3.5 12.5 12.5M12.5 3.5l-9 9"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function HomeShell({
  dark,
  activePage = "home",
  onSetTheme,
  dashboardSession,
  children,
}: HomeShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  const footerHref = (href: string) =>
    activePage !== "home" && href.startsWith("#") && !href.startsWith("#/")
      ? `${routeHref("home")}${href.slice(1)}`
      : href;

  useEffect(() => {
    document.body.classList.add("ace-home-body");
    return () => {
      document.body.classList.remove("ace-home-body");
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const media = window.matchMedia("(min-width: 901px)");
    if (media.matches) {
      setMenuOpen(false);
      return;
    }
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMenuOpen(false);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [menuOpen]);

  const handleTheme = () => {
    onSetTheme(dark ? "light" : "dark");
  };

  const closeMenu = () => setMenuOpen(false);

  const inviteUrl = dashboardSession?.inviteUrl ?? ACE_META.inviteUrl;
  // Páginas sem hero escuro (docs, uitests) usam o header "leitura": sticky, tinta sobre o fundo.
  const isDocs = activePage === "docs" || activePage === "uitests";

  const handleSkipClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById("conteudo")?.focus();
  };

  const handleLogout = () => {
    closeMenu();
    dashboardSession?.logout();
  };

  const handleToTop = () => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  if (activePage === "dashboard") {
    return (
      <HomeThemeContext.Provider value={dark}>
        <div className="ace-home">
          <div
            className="dashboard-home-scope"
            onKeyDownCapture={(event) => { event.currentTarget.dataset.keyboard = "true"; }}
            onPointerDownCapture={(event) => { delete event.currentTarget.dataset.keyboard; }}
          >
            <a className="skip-link" href="#conteudo" onClick={handleSkipClick}>
              Pular para o conteúdo
            </a>
            <header className="dash-bar">
              <a className="brand" href={routeHref("home")} aria-label="Ace, início">
                <img src="./assets/ace.svg" alt="" width={36} height={36} />
                <span className="brand-word">ace</span>
              </a>
              <span className="dash-label">Dashboard</span>
              <div className="dash-actions">
                <a href={routeHref("docs")} className="dash-docs">Documentação</a>
                <button
                  className="dash-icon"
                  type="button"
                  aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
                  onClick={handleTheme}
                >
                  <span className="dash-theme" data-dark={dark} aria-hidden="true">
                    <SunIcon /><MoonIcon />
                  </span>
                </button>
                {dashboardSession ? (
                  <>
                    <span className="dash-account">
                      <SessionAvatar session={dashboardSession} />
                      <span className="nav-session-name">
                        {dashboardSession.username}
                        {dashboardSession.discriminator && dashboardSession.discriminator !== "0" &&
                          `#${dashboardSession.discriminator}`}
                      </span>
                    </span>
                    <button type="button" className="dash-action" onClick={handleLogout}>Sair</button>
                  </>
                ) : (
                  <>
                    <span className="dash-preview">Prévia local</span>
                    <a className="dash-action" href="#/dashboard/entrar">Entrar<span> com Fluxer</span></a>
                  </>
                )}
              </div>
            </header>
            {children}
          </div>
        </div>
      </HomeThemeContext.Provider>
    );
  }

  return (
    <HomeThemeContext.Provider value={dark}>
      <div className={isDocs ? "ace-home docs-shell" : "ace-home"}>
        <a className="skip-link" href="#conteudo" onClick={handleSkipClick}>
          Pular para o conteúdo
        </a>

        <header
          className="site-header"
          data-open={menuOpen ? "true" : "false"}
        >
          <div className="wrap nav-row">
            <a className="brand" href={routeHref("home")} aria-label="Ace, início">
              <img
                className="brand-ace"
                src="./assets/expressions/ace-nav-wink.png"
                alt=""
                width={34}
                height={34}
              />
              <span className="brand-word">ace</span>
            </a>

            <nav className="desk-nav" aria-label="Principal">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={routeHref(item.id)}
                  aria-current={item.id === activePage ? "page" : undefined}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="nav-actions">
              <button
                className="theme-toggle"
                type="button"
                aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
                onClick={handleTheme}
              >
                {dark ? <SunIcon /> : <MoonIcon />}
              </button>

              {!isDocs && (
                <a
                  className="nav-invite"
                  href={inviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Adicionar ao Fluxer
                </a>
              )}

              <button
                ref={menuButtonRef}
                className="menu-button"
                type="button"
                aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
                aria-expanded={menuOpen}
                aria-controls="home-mobile-menu"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <MenuIcon open={menuOpen} />
              </button>
            </div>
          </div>

          {menuOpen && (
            <div className="mobile-menu" id="home-mobile-menu">
              <nav className="mobile-links" aria-label="Principal no celular">
                {NAV_ITEMS.map((item) => (
                  <a
                    key={item.id}
                    href={routeHref(item.id)}
                    aria-current={item.id === activePage ? "page" : undefined}
                    onClick={closeMenu}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
              {!isDocs && (
                <a
                  className="mobile-invite"
                  href={inviteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={closeMenu}
                >
                  Adicionar ao Fluxer
                </a>
              )}
            </div>
          )}
        </header>

        {children}

        <footer className={isDocs ? "site-footer docs-footer" : "site-footer"}>
          {isDocs ? (
            <div className="wrap docs-footer-row">
              <a href={routeHref("home")}>Ace</a>
              <span aria-hidden="true" className="docs-footer-separator">
                /
              </span>
              <span>{ACE_META.version}</span>
              <span aria-hidden="true" className="docs-footer-separator">
                /
              </span>
              <a
                href={ACE_META.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub
              </a>
              <span aria-hidden="true" className="docs-footer-separator">
                /
              </span>
              <a
                href={ACE_META.licenseUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Licença {ACE_META.licenseName}
              </a>
            </div>
          ) : (
            <>
              <div className="wrap footer-wrap">
                <div className="footer-top">
                  <div className="footer-brand">
                    <a className="footer-logo" href={routeHref("home")}>
                      <img
                        src="./assets/expressions/ace-01-normal.png"
                        alt=""
                        width={30}
                        height={30}
                      />
                      <b>ace</b>
                    </a>
                    <p className="footer-tagline">
                      Um bot leve para o seu Fluxer.
                    </p>
                    <p className="footer-note">
                      Criado e mantido por horizzon3507, um projeto independente de
                      código aberto para o Fluxer.
                    </p>
                  </div>

                  <div className="footer-cols">
                    {FOOTER_COLUMNS.map((column) => (
                      <div className="footer-col" key={column.index}>
                        <span className="footer-label">
                          <span className="footer-index">{column.index} /</span>{" "}
                          {column.title}
                        </span>
                        {column.links.map((link) => (
                          <a
                            key={link.label}
                            href={footerHref(link.href)}
                            target={link.external ? "_blank" : undefined}
                            rel={link.external ? "noopener noreferrer" : undefined}
                          >
                            {link.label}
                          </a>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="footer-wordmark" aria-hidden="true">
                  ace
                </div>

                <div className="footer-bottom">
                  <div className="footer-legal">
                    <p className="footer-legal-main">
                      Ace, bot para Fluxer · Licença{" "}
                      <a
                        href={ACE_META.licenseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {ACE_META.licenseName}
                      </a>{" "}
                      · Código aberto no{" "}
                      <a
                        href={ACE_META.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        GitHub
                      </a>{" "}
                      · {ACE_META.framework} · {ACE_META.runtime}
                    </p>
                    <p className="footer-legal-sub">
                      © 2026 horyworks
                    </p>
                  </div>
                  <button
                    className="to-top"
                    type="button"
                    aria-label="Voltar ao topo"
                    onClick={handleToTop}
                  >
                    <ArrowUpIcon />
                  </button>
                </div>
              </div>
            </>
          )}
        </footer>
      </div>
    </HomeThemeContext.Provider>
  );
}
