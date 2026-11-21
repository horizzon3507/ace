import { useEffect, useState, type ReactNode } from "react";
import { Close, Icon, Menu } from "@/components/lime/icon";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import { List, ListItem } from "@/components/lime/ui/list";
import { Separator } from "@/components/lime/ui/separator";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/lime/ui/sheet";
import { ACE_META } from "@/data/ace";
import { routeHref, type ParsedRoute, type RouteId } from "@/lib/router";

type SiteShellProps = {
  readonly route: ParsedRoute;
  readonly dark: boolean;
  readonly onToggleTheme: () => void;
  readonly children: ReactNode;
};

const HEADER_NAV_ITEMS: readonly { readonly id: RouteId; readonly label: string }[] = [
  { id: "home", label: "Início" },
  { id: "commands", label: "Comandos" },
  { id: "agent", label: "Agente IA" },
  { id: "docs", label: "Docs" },
];

const ALL_NAV_ITEMS: readonly { readonly id: RouteId; readonly label: string }[] = [
  ...HEADER_NAV_ITEMS,
  { id: "changelog", label: "Changelog" },
];

export function SiteShell({
  route,
  dark,
  onToggleTheme,
  children,
}: SiteShellProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(true);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [route.hash]);

  return (
    <div className="flex min-h-dvh flex-col bg-page text-fg">
      {bannerOpen && (
        <div className="w-full border-b border-line bg-accent-wash">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg">
              <span>
                Ace 1.0 Canary chegou com agente de IA e gráficos em canvas.
              </span>
              <a
                href={routeHref("changelog")}
                className="rounded-sm font-medium text-fg underline underline-offset-4"
              >
                Ver novidades
              </a>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Ocultar aviso"
              onClick={() => setBannerOpen(false)}
            >
              <Icon icon={Close} size={16} />
            </Button>
          </div>
        </div>
      )}

      <header
        className={
          scrolled
            ? "sticky top-0 z-10 flex h-16 w-full shrink-0 items-center border-b border-line bg-page"
            : "sticky top-0 z-10 flex h-16 w-full shrink-0 items-center bg-page"
        }
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <a
              href={routeHref("home")}
              className="flex items-center gap-2.5 rounded-control text-fg"
            >
              <img
                src="./assets/ace.svg"
                alt=""
                width={28}
                height={28}
                className="size-7 shrink-0"
              />
              <span className="text-base font-semibold tracking-tight text-fg">
                {ACE_META.name}
              </span>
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
            <Button variant="ghost" size="sm" onClick={onToggleTheme}>
              {dark ? "Tema claro" : "Tema escuro"}
            </Button>

            <Button
              variant="solid"
              size="sm"
              className="hidden sm:inline-flex"
              render={
                <a
                  href={ACE_META.inviteUrl}
                  target="_blank"
                  rel="noreferrer"
                />
              }
              nativeButton={false}
            >
              Adicionar bot
            </Button>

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
              {ALL_NAV_ITEMS.map((item) => (
                <ListItem
                  key={item.id}
                  title={item.label}
                  href={routeHref(item.id)}
                />
              ))}
            </List>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <div className="flex-1">{children}</div>

      <footer className="mt-16 w-full border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="flex flex-col gap-3 md:col-span-5">
              <div className="flex items-center gap-2.5">
                <img
                  src="./assets/ace.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="size-6 shrink-0"
                />
                <span className="text-base font-semibold text-fg">
                  {ACE_META.name}
                </span>
                <Badge variant="outline">{ACE_META.version}</Badge>
              </div>
              <p className="max-w-sm text-sm leading-normal text-fg-2">
                Bot multifuncional para o Fluxer com moderação, utilidades,
                prefixo por servidor e agente de IA multi-modelo rodando em
                Cloudflare Workers AI.
              </p>
            </div>

            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="text-sm font-semibold text-fg">Páginas</span>
              <div className="flex flex-col gap-1">
                {ALL_NAV_ITEMS.map((item) => (
                  <a
                    key={item.id}
                    href={routeHref(item.id)}
                    className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 md:col-span-3">
              <span className="text-sm font-semibold text-fg">
                Documentação
              </span>
              <div className="flex flex-col gap-1">
                <a
                  href={routeHref("docs", "inicio")}
                  className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                >
                  Início rápido
                </a>
                <a
                  href={routeHref("docs", "configuracao")}
                  className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                >
                  Configuração e Workers AI
                </a>
                <a
                  href={routeHref("docs", "moderacao")}
                  className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                >
                  Guia de moderação
                </a>
                <a
                  href={routeHref("docs", "marca")}
                  className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                >
                  Manual de marca
                </a>
              </div>
            </div>

            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="text-sm font-semibold text-fg">Projeto</span>
              <div className="flex flex-col gap-1">
                <a
                  href={ACE_META.inviteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                >
                  Adicionar ao Fluxer
                </a>
                <a
                  href={ACE_META.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                >
                  Código no GitHub
                </a>
                <a
                  href={ACE_META.licenseUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm py-1 text-sm text-fg-2 hover:text-fg"
                >
                  Licença {ACE_META.licenseName}
                </a>
              </div>
            </div>
          </div>

          <Separator decorative />

          <div className="flex flex-col gap-2 text-sm text-fg-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {ACE_META.name} {ACE_META.version}
            </span>
            <span>
              {ACE_META.framework}, {ACE_META.licenseName}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
