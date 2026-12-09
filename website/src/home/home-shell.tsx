import { useEffect, useRef, useState, type ReactNode } from "react";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./home.css";
import { ACE_META } from "@/data/ace";
import { routeHref, type RouteId } from "@/lib/router";
import { HomeThemeContext } from "./home-theme";

type HomeShellProps = {
  readonly dark: boolean;
  readonly onSetTheme: (mode: "light" | "dark") => void;
  readonly children: ReactNode;
};

const NAV_ITEMS: readonly { readonly id: RouteId; readonly label: string }[] = [
  { id: "commands", label: "Comandos" },
  { id: "agent", label: "Agente" },
  { id: "docs", label: "Docs" },
  { id: "dashboard", label: "Dashboard" },
];

const FOOTER_COLUMNS: readonly {
  readonly title: string;
  readonly links: readonly {
    readonly label: string;
    readonly href: string;
    readonly external?: boolean;
  }[];
}[] = [
  {
    title: "Usar o Ace",
    links: [
      { label: "Adicionar ao Fluxer", href: ACE_META.inviteUrl, external: true },
      { label: "Comandos", href: routeHref("commands") },
      { label: "Guia de início", href: routeHref("docs", "inicio") },
    ],
  },
  {
    title: "Entender",
    links: [
      { label: "Documentação", href: routeHref("docs") },
      { label: "Agente de IA", href: routeHref("agent") },
      { label: "Dashboard", href: routeHref("dashboard") },
      { label: "Novidades", href: routeHref("changelog") },
    ],
  },
  {
    title: "Projeto",
    links: [
      { label: "GitHub", href: ACE_META.repoUrl, external: true },
      {
        label: `Licença ${ACE_META.licenseName}`,
        href: ACE_META.licenseUrl,
        external: true,
      },
      {
        label: "Segurança",
        href: `${ACE_META.repoUrl}/blob/main/SECURITY.md`,
        external: true,
      },
    ],
  },
];

function SunIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="3.1" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 1.4v1.5M8 13.1v1.5M1.4 8h1.5M13.1 8h1.5M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M12.7 3.3l-1.1 1.1M4.4 11.6l-1.1 1.1"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M13.4 9.7A5.7 5.7 0 0 1 6.3 2.6a5.7 5.7 0 1 0 7.1 7.1Z"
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
        d="M7 12V2M7 2 2.5 6.5M7 2l4.5 4.5"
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
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      {open ? (
        <path
          d="M4 4l10 10M14 4 4 14"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M2.5 5h13M2.5 9h13M2.5 13h13"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function HomeShell({ dark, onSetTheme, children }: HomeShellProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    document.body.classList.add("ace-home-body");
    return () => {
      document.body.classList.remove("ace-home-body");
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 28);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const handleTheme = () => {
    onSetTheme(dark ? "light" : "dark");
  };

  const closeMenu = () => setMenuOpen(false);

  const handleToTop = () => {
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  return (
    <HomeThemeContext.Provider value={dark}>
      <div className="ace-home">
        <a className="skip-link" href="#conteudo">
          Pular para o conteúdo
        </a>

        <header
          className="site-header"
          data-scrolled={scrolled ? "true" : "false"}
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
              <span className="brand-tail">para Fluxer</span>
            </a>

            <nav className="desk-nav" aria-label="Principal">
              {NAV_ITEMS.map((item) => (
                <a key={item.id} href={routeHref(item.id)}>
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="nav-actions">
              <button
                className="theme-toggle"
                type="button"
                aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
                title={dark ? "Ativar tema claro" : "Ativar tema escuro"}
                onClick={handleTheme}
              >
                {dark ? <SunIcon /> : <MoonIcon />}
              </button>

              <a
                className="nav-invite"
                href={ACE_META.inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Adicionar ao Fluxer
              </a>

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
                    onClick={closeMenu}
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
              <a
                className="btn primary mobile-invite"
                href={ACE_META.inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={closeMenu}
              >
                Adicionar ao Fluxer
              </a>
            </div>
          )}
        </header>

        {children}

        <footer className="site-footer">
          <div className="wrap">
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
                  Um bot leve e expressivo para o seu servidor no Fluxer.
                </p>
                <p className="footer-note">
                  Feito e mantido por horizzon3507, em código aberto.
                </p>
              </div>

              <div className="footer-cols">
                {FOOTER_COLUMNS.map((column) => (
                  <div className="footer-col" key={column.title}>
                    <span className="footer-label">{column.title}</span>
                    {column.links.map((link) => (
                      <a
                        key={link.label}
                        href={link.href}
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
              ace<span>.</span>
            </div>

            <div className="footer-bottom">
              <span>
                © 2026 Ace · {ACE_META.licenseName} · {ACE_META.framework} ·{" "}
                {ACE_META.runtime}
              </span>
              <button
                className="to-top"
                type="button"
                aria-label="Voltar ao topo"
                onClick={handleToTop}
              >
                Voltar ao topo <ArrowUpIcon />
              </button>
            </div>
          </div>
        </footer>
      </div>
    </HomeThemeContext.Provider>
  );
}
