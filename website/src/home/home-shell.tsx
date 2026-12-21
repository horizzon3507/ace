import {
  createContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  Suspense,
  lazy,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import "./shell.css";
import type { DashboardHeaderSession } from "@/lib/dashboard-session";
import { ACE_META } from "@/data/ace";
import type { DocGroupId } from "@/data/docs";
import { routeHref, type RouteId } from "@/lib/router";
import { AceStaticSvg } from "./ace-static";
import { DashboardThemeToggle, HomeThemeContext } from "./home-theme";
import { ArrowLeft } from "./ui-icons";

const SiteFooter = lazy(() => import("./site-footer"));

type HomeShellProps = {
  readonly dark: boolean;
  readonly activePage?: RouteId;
  readonly activeDocGroup?: DocGroupId;
  readonly onDocsExit?: () => void;
  readonly onSetTheme: (
    mode: "light" | "dark",
    origin?: { readonly x: number; readonly y: number },
  ) => void;
  readonly dashboardSession?: DashboardHeaderSession | null;
  readonly children: ReactNode;
};

const NAV_ITEMS: readonly { readonly id: RouteId; readonly label: string }[] = [
  { id: "commands", label: "Comandos" },
  { id: "agent", label: "Agente" },
  { id: "docs", label: "Docs" },
  { id: "dashboard", label: "Dashboard" },
];

const DOC_NAV_ITEMS: readonly {
  readonly group: DocGroupId;
  readonly slug: string;
}[] = [
  { group: "Primeiros passos", slug: "inicio" },
  { group: "Dashboard", slug: "dashboard" },
  { group: "Agente", slug: "agente-ia" },
  { group: "Projeto", slug: "marca" },
  { group: "Comandos", slug: "comandos" },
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

function BrandLockup({
  size,
  iconClassName,
  href = routeHref("home"),
  label = "Ace, início",
}: {
  readonly size: number;
  readonly iconClassName?: string;
  readonly href?: string;
  readonly label?: string;
}) {
  const [blinkAt, setBlinkAt] = useState(0);
  const blink = () => setBlinkAt(performance.now());
  return (
    <a
      className="brand"
      href={href}
      aria-label={label}
      onPointerEnter={blink}
      onFocus={blink}
    >
      <AceStaticSvg size={size} className={iconClassName} blinkAt={blinkAt} />
      <span className="brand-word" aria-hidden="true"><span>A</span><span>c</span><span>e</span></span>
    </a>
  );
}

export const HomeHeroRef = createContext<((node: HTMLElement | null) => void) | null>(null);

export function HomeShell({
  dark,
  activePage = "home",
  activeDocGroup = "Primeiros passos",
  onDocsExit,
  onSetTheme,
  dashboardSession,
  children,
}: HomeShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const [hero, setHero] = useState<HTMLElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const [navPill, setNavPill] = useState<{ readonly x: number; readonly w: number } | null>(null);
  const isDocs = activePage === "docs" || activePage === "uitests";
  const headerNav = isDocs
    ? DOC_NAV_ITEMS.map((item) => ({
        key: item.group,
        label: item.group === "Primeiros passos" ? "Introdução" : item.group,
        href: routeHref("docs", item.slug),
        active: item.group === activeDocGroup,
      }))
    : NAV_ITEMS.map((item) => ({
        key: item.id,
        label: item.label,
        href: routeHref(item.id),
        active: item.id === activePage,
      }));

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const active = nav.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!active) {
      setNavPill(null);
      return;
    }
    const update = () => {
      const navRect = nav.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      const x = rect.left - navRect.left;
      const w = rect.width;
      setNavPill((prev) => prev?.x === x && prev.w === w ? prev : { x, w });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    observer.observe(active);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [activePage, activeDocGroup]);

  useEffect(() => {
    document.body.classList.add("ace-home-body");
    return () => {
      document.body.classList.remove("ace-home-body");
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [activePage]);

  useEffect(() => {
    if (isDocs || activePage === "dashboard" || activePage === "commands") {
      setScrolled(false);
      return;
    }
    const home = activePage === "home";
    const target = home ? hero : sentinelRef.current;
    if (!target || typeof IntersectionObserver === "undefined") {
      setScrolled(false);
      return;
    }
    let returning: Animation | undefined;
    const restoreHeader = () => {
      returning = undefined;
      setScrolled(false);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!home) {
        setScrolled(!entry.isIntersecting);
        return;
      }
      if (entry.boundingClientRect.bottom <= 0) {
        if (returning) {
          returning.removeEventListener("finish", restoreHeader);
          returning.reverse();
          returning = undefined;
        }
        setScrolled(true);
        return;
      }
      const drop = headerRef.current?.getAnimations().find(
        animation => animation instanceof CSSAnimation && animation.animationName === "home-nav-drop",
      );
      if (!drop || window.scrollY === 0) {
        setScrolled(false);
        return;
      }
      returning = drop;
      drop.addEventListener("finish", restoreHeader, { once: true });
      drop.reverse();
      drop.updatePlaybackRate(-1.6);
    }, { threshold: home ? Number.EPSILON : 0 });
    observer.observe(target);
    return () => {
      observer.disconnect();
      returning?.removeEventListener("finish", restoreHeader);
    };
  }, [isDocs, activePage, hero]);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const header = headerRef.current;
      if (!header) return;
      const focusables = [...header.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")]
        .filter((element) => element.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const header = headerRef.current;
      if (header && !header.contains(event.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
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

  const handleTheme = (event: ReactMouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    onSetTheme(dark ? "light" : "dark", {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  const closeMenu = () => setMenuOpen(false);

  const inviteUrl = routeHref("dashboard");

  const handleSkipClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById("conteudo")?.focus();
  };

  const handleLogout = () => {
    closeMenu();
    dashboardSession?.logout();
  };

  if (activePage === "dashboard") {
    const themeToggle = (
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
    );
    return (
      <HomeThemeContext.Provider value={dark}>
        <div className="ace-home">
          <div
            className="dashboard-home-scope ace-ui"
            onKeyDownCapture={(event) => { event.currentTarget.dataset.keyboard = "true"; }}
            onPointerDownCapture={(event) => { delete event.currentTarget.dataset.keyboard; }}
          >
            <a className="skip-link" href="#conteudo" onClick={handleSkipClick}>
              Pular para o conteúdo
            </a>
            <header className="dash-bar">
              <div className="dash-bar-lead">
                <button
                  className="dash-icon dash-menu"
                  type="button"
                  aria-label="Abrir menu"
                  onClick={() => window.dispatchEvent(new Event("dash-open-menu"))}
                >
                  <MenuIcon open={false} />
                </button>
                <BrandLockup size={28} />
                <span className="dash-label">Dashboard</span>
              </div>
              <nav className="dash-reference" aria-label="Referências">
                <a href={routeHref("docs")}>Documentação</a>
                <a href={routeHref("commands")}>Comandos</a>
              </nav>
              <div className="dash-actions">
                {themeToggle}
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
                    <a className="dash-action" href={import.meta.env.DEV ? "#/dashboard/entrar" : "/api/auth/login"}>
                      <img className="dash-fluxer" width="18" height="18" alt="" referrerPolicy="no-referrer"
                        src="https://fluxer.com/press/download/fluxer-symbol-white.svg"
                        onError={event => { event.currentTarget.hidden = true; }} />
                      <svg className="dash-login-fallback" width="18" height="18" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h12m-5-5 5 5-5 5" />
                      </svg>
                      <span>Entrar<span> com Fluxer</span></span>
                    </a>
                  </>
                )}
              </div>
            </header>
            <div className="dash-layout">
              <aside className="dash-sidebar" id="dashboard-nav-slot" aria-label="Navegação do painel" />
              <DashboardThemeToggle.Provider value={themeToggle}>
                {children}
              </DashboardThemeToggle.Provider>
            </div>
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

        <div ref={sentinelRef} className="nav-sentinel" aria-hidden="true" />

        <header
          ref={headerRef}
          className="site-header"
          data-home={activePage === "home" ? "true" : undefined}
          data-overlay={activePage === "commands" ? "true" : undefined}
          data-open={menuOpen ? "true" : "false"}
          data-scrolled={scrolled ? "true" : "false"}
        >
          <div className="wrap nav-row">
            <div className="nav-lead">
              {isDocs && (
                <button
                  type="button"
                  className="docs-back"
                  onClick={onDocsExit}
                  aria-label="Voltar para o site"
                  title="Voltar para o site"
                >
                  <ArrowLeft size={17} />
                </button>
              )}
              <BrandLockup
                size={24}
                iconClassName="brand-ace"
                href={isDocs ? routeHref("docs", "inicio") : routeHref("home")}
                label={isDocs ? "Ace, início da documentação" : "Ace, início"}
              />
            </div>

            <nav
              ref={navRef}
              className="desk-nav"
              aria-label={isDocs ? "Documentação" : "Principal"}
            >
              <span
                className="desk-nav-pill"
                aria-hidden="true"
                data-ready={navPill ? "true" : "false"}
                style={navPill ? { transform: `translateX(${navPill.x}px)`, width: `${navPill.w}px` } : undefined}
              />
              {headerNav.map((item) => (
                <a
                  key={item.key}
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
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
                <span
                  className="nav-invite-slot"
                  data-visible={
                    activePage !== "home" || scrolled ? "true" : "false"
                  }
                >
                  <a
                    className="nav-invite"
                    href={inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={
                      activePage !== "home" || scrolled ? undefined : -1
                    }
                    aria-hidden={
                      activePage !== "home" || scrolled ? undefined : true
                    }
                  >
                    <span className="nav-invite-long">Adicionar ao Fluxer</span>
                    <span className="nav-invite-short">Adicionar</span>
                  </a>
                </span>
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
              <nav
                className="mobile-links"
                aria-label={
                  isDocs ? "Documentação no celular" : "Principal no celular"
                }
              >
                {isDocs && (
                  <button
                    type="button"
                    className="docs-back"
                    onClick={() => {
                      closeMenu();
                      onDocsExit?.();
                    }}
                    aria-label="Voltar para o site"
                  >
                    <ArrowLeft size={16} />
                    <span>Voltar ao site</span>
                  </button>
                )}
                {headerNav.map((item) => (
                  <a
                    key={item.key}
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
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

        {menuOpen && (
          <div
            className="menu-scrim"
            aria-hidden="true"
            onClick={closeMenu}
          />
        )}

        <HomeHeroRef.Provider value={setHero}>{children}</HomeHeroRef.Provider>

        <footer className={isDocs ? "site-footer docs-footer" : "site-footer"}>
          {isDocs ? (
            <div className="wrap docs-footer-row">
              <div className="docs-footer-group docs-footer-brand">
                <a
                  href={routeHref("docs", "inicio")}
                  aria-label="Ace, início da documentação"
                >
                  Ace
                </a>
                <span aria-hidden="true" className="docs-footer-dot">
                  ·
                </span>
                <a
                  className="docs-footer-version"
                  href={
                    ACE_META.commit
                      ? `${ACE_META.repoUrl}/commit/${ACE_META.commit}`
                      : routeHref("changelog")
                  }
                  target={ACE_META.commit ? "_blank" : undefined}
                  rel={ACE_META.commit ? "noopener noreferrer" : undefined}
                  title={
                    ACE_META.commit
                      ? `Commit ${ACE_META.commit}`
                      : "Ver novidades"
                  }
                >
                  {ACE_META.version}
                  {ACE_META.commit && (
                    <span className="sr-only"> (abre em nova aba)</span>
                  )}
                </a>
              </div>
              <nav
                className="docs-footer-group docs-footer-links"
                aria-label="Rodapé"
              >
                <a
                  href={ACE_META.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
                <span aria-hidden="true" className="docs-footer-dot">
                  ·
                </span>
                <a
                  href={ACE_META.licenseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Licença
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
              </nav>
            </div>
          ) : (
            <Suspense fallback={null}>
              <SiteFooter activePage={activePage} />
            </Suspense>
          )}
        </footer>
      </div>
    </HomeThemeContext.Provider>
  );
}
