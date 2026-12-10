import { useEffect, useState, type ReactNode } from "react";
import {
  Add,
  Asleep,
  Icon,
  Light,
  Menu,
  Mobile,
  Screen,
  Tablet,
} from "@/components/lime/icon";
import { Avatar } from "@/components/lime/ui/avatar";
import { Button } from "@/components/lime/ui/button";
import { List, ListItem } from "@/components/lime/ui/list";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/lime/ui/sheet";
import { ACE_META } from "@/data/ace";
import { routeHref, type ParsedRoute, type RouteId } from "@/lib/router";

export type ThemeMode = "system" | "light" | "dark";

type DeviceKind = "mobile" | "tablet" | "desktop";

export type DashboardHeaderSession = {
  readonly username: string;
  readonly discriminator: string | null;
  readonly avatarUrl: string | null;
  readonly inviteUrl: string;
  readonly logout: () => void;
};

type SiteShellProps = {
  readonly route: ParsedRoute;
  readonly themeMode: ThemeMode;
  readonly onCycleTheme: () => void;
  readonly dashboardSession?: DashboardHeaderSession | null;
  readonly children: ReactNode;
};

type FooterLink = {
  readonly href: string;
  readonly label: string;
  readonly external?: boolean;
};

type FooterColumn = {
  readonly title: string;
  readonly links: readonly FooterLink[];
};

const HEADER_NAV_ITEMS: readonly { readonly id: RouteId; readonly label: string }[] = [
  { id: "home", label: "Início" },
  { id: "commands", label: "Comandos" },
  { id: "agent", label: "Agente" },
  { id: "docs", label: "Docs" },
  { id: "changelog", label: "Novidades" },
];

const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: "Explorar",
    links: [
      { href: routeHref("home"), label: "Início" },
      { href: routeHref("commands"), label: "Comandos" },
      { href: routeHref("agent"), label: "Agente" },
      { href: routeHref("dashboard"), label: "Dashboard" },
      { href: routeHref("changelog"), label: "Novidades" },
    ],
  },
  {
    title: "Guias",
    links: [
      { href: routeHref("docs", "inicio"), label: "Primeiros passos" },
      { href: routeHref("docs", "moderacao"), label: "Moderação" },
      { href: routeHref("docs", "prefixo-autorole"), label: "Prefixo e cargos" },
      { href: routeHref("docs", "agente-ia"), label: "Documentação da IA" },
    ],
  },
  {
    title: "Projeto",
    links: [
      { href: routeHref("project"), label: "Projeto" },
      { href: routeHref("security"), label: "Segurança" },
      { href: ACE_META.inviteUrl, label: "Adicionar ao Fluxer", external: true },
      { href: ACE_META.repoUrl, label: "Código no GitHub", external: true },
      {
        href: ACE_META.licenseUrl,
        label: "Licença",
        external: true,
      },
    ],
  },
];

function detectDeviceKind(): DeviceKind {
  const width = window.innerWidth;
  const ua = navigator.userAgent;
  if (
    /iPad|Tablet|PlayBook|Silk/i.test(ua) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua))
  ) {
    return "tablet";
  }
  if (/Mobi|iPhone|iPod|Android/i.test(ua) || width < 640) {
    return "mobile";
  }
  if (width < 1024 && window.matchMedia("(pointer: coarse)").matches) {
    return "tablet";
  }
  return "desktop";
}

function themeLabel(mode: ThemeMode): string {
  if (mode === "light") return "Tema claro (clique para alternar)";
  if (mode === "dark") return "Tema escuro (clique para alternar)";
  return "Tema do sistema (clique para alternar)";
}

export function SiteShell({
  route,
  themeMode,
  onCycleTheme,
  dashboardSession,
  children,
}: SiteShellProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [device, setDevice] = useState<DeviceKind>(() => detectDeviceKind());
  const [winkRun, setWinkRun] = useState(0);
  const [winking, setWinking] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onResize = () => setDevice(detectDeviceKind());
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [route.hash]);

  useEffect(() => {
    if (!winking) return;
    const timer = window.setTimeout(() => setWinking(false), 520);
    return () => window.clearTimeout(timer);
  }, [winking, winkRun]);

  const triggerWink = () => {
    setWinkRun((n) => n + 1);
    setWinking(true);
  };

  const systemIcon =
    device === "mobile" ? Mobile : device === "tablet" ? Tablet : Screen;
  const themeIcon =
    themeMode === "light" ? Light : themeMode === "dark" ? Asleep : systemIcon;

  return (
    <div className="flex min-h-dvh flex-col bg-page text-fg">
      <header
        className={
          scrolled || route.page === "dashboard"
            ? "sticky top-0 z-10 flex h-16 w-full shrink-0 items-center border-b border-line bg-page"
            : "sticky top-0 z-10 flex h-16 w-full shrink-0 items-center bg-page"
        }
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <a
              href={routeHref("home")}
              aria-label="Ace, página inicial"
              onMouseEnter={triggerWink}
              className="flex size-8 shrink-0 items-center justify-center rounded-control text-fg"
            >
              <img
                key={winking ? `wink-${winkRun}` : "normal"}
                src={
                  winking
                    ? `./assets/expressions/ace-nav-wink.png?v=${winkRun}`
                    : "./assets/expressions/ace-01-normal.png"
                }
                alt=""
                width={32}
                height={32}
                className="size-8 shrink-0"
              />
            </a>

            <nav
              aria-label="Navegação principal"
              className="hidden items-center gap-1 md:flex"
            >
              {HEADER_NAV_ITEMS.map((item) => {
                const active = route.page === item.id;
                return (
                  <Button
                    key={item.id}
                    variant={active ? "secondary" : "ghost"}
                    size="sm"
                    render={
                      <a
                        href={routeHref(item.id)}
                        aria-current={active ? "page" : undefined}
                      />
                    }
                    nativeButton={false}
                  >
                    {item.label}
                  </Button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={themeLabel(themeMode)}
              title={themeLabel(themeMode)}
              onClick={onCycleTheme}
            >
              <Icon icon={themeIcon} size={16} />
            </Button>

            {route.page === "dashboard" && dashboardSession ? (
              <>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Adicionar ao Fluxer"
                  title="Adicionar ao Fluxer"
                  render={
                    <a
                      href={dashboardSession.inviteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                  nativeButton={false}
                >
                  <Icon icon={Add} size={16} />
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  title="Clique para sair"
                  onClick={dashboardSession.logout}
                >
                  <Avatar
                    src={dashboardSession.avatarUrl ?? undefined}
                    name={dashboardSession.username}
                    size="xs"
                  />
                  <span className="max-w-36 truncate text-sm font-medium text-fg">
                    {dashboardSession.username}
                    {dashboardSession.discriminator &&
                      dashboardSession.discriminator !== "0" && (
                        <span className="font-mono text-xs text-fg-3">
                          #{dashboardSession.discriminator}
                        </span>
                      )}
                  </span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant={route.page === "dashboard" ? "secondary" : "outline"}
                  size="sm"
                  className="hidden sm:inline-flex"
                  render={
                    <a
                      href={routeHref("dashboard")}
                      aria-current={
                        route.page === "dashboard" ? "page" : undefined
                      }
                    />
                  }
                  nativeButton={false}
                >
                  Dashboard
                </Button>

                <Button
                  variant="solid"
                  size="sm"
                  className="hidden sm:inline-flex"
                  render={
                    <a
                      href={ACE_META.inviteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  }
                  nativeButton={false}
                >
                  Adicionar ao Fluxer
                </Button>
              </>
            )}

            <Button
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              aria-label="Abrir menu de navegação"
              onClick={() => setMenuOpen(true)}
            >
              <Icon icon={Menu} size={16} />
            </Button>
          </div>
        </div>
      </header>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Navegação</SheetTitle>
          </SheetHeader>
          <SheetBody>
            <List className="-mx-4">
              {HEADER_NAV_ITEMS.map((item) => (
                <ListItem
                  key={item.id}
                  title={item.label}
                  href={routeHref(item.id)}
                />
              ))}
              {route.page === "dashboard" && dashboardSession ? (
                <ListItem
                  title="Sair"
                  onClick={() => {
                    setMenuOpen(false);
                    dashboardSession.logout();
                  }}
                />
              ) : (
                <ListItem title="Dashboard" href={routeHref("dashboard")} />
              )}
            </List>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <div className="flex flex-1 flex-col">{children}</div>

      {route.page !== "dashboard" && (
      <footer className="mt-24 w-full border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
            <div className="flex flex-col items-start gap-4 md:col-span-5">
              <a
                href={routeHref("home")}
                className="flex items-center gap-3 rounded-control text-fg"
              >
                <img
                  src="./assets/expressions/ace-01-normal.png"
                  alt=""
                  width={36}
                  height={36}
                  className="size-9 shrink-0"
                />
                <span className="text-base font-semibold tracking-tight text-fg">
                  {ACE_META.name}
                </span>
              </a>

              <p className="max-w-sm text-sm leading-normal text-fg-2">
                Bot leve e expressivo para conversar, criar imagens e manter o
                seu servidor no Fluxer organizado.
              </p>

              <Button
                variant="outline"
                size="sm"
                render={
                  <a
                    href={ACE_META.inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
                nativeButton={false}
              >
                Adicionar ao Fluxer
              </Button>
            </div>

            <nav
              aria-label="Links do rodapé"
              className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7"
            >
              {FOOTER_COLUMNS.map((column) => (
                <div key={column.title} className="flex flex-col gap-3">
                  <span className="text-xs font-semibold text-fg">
                    {column.title}
                  </span>
                  <ul className="flex flex-col gap-2">
                    {column.links.map((link) => (
                      <li key={link.label}>
                        <a
                          href={link.href}
                          target={link.external ? "_blank" : undefined}
                          rel={link.external ? "noreferrer" : undefined}
                          className="inline-flex min-h-11 items-center rounded-sm text-sm text-fg-2 hover:text-fg sm:min-h-6"
                        >
                          {link.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-6 text-xs text-fg-3 sm:flex-row sm:items-center sm:justify-between">
            <span>© horyworks 2026</span>
            <span className="font-mono">
              v{ACE_META.version} · {ACE_META.mainCommit}
            </span>
          </div>
        </div>
      </footer>
      )}
    </div>
  );
}
