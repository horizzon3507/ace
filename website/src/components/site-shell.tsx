import { useEffect, useState, type ReactNode } from "react";
import { Icon, Menu } from "@/components/lime/icon";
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

const FOOTER_LINKS: readonly { readonly href: string; readonly label: string; readonly external?: boolean }[] = [
  { href: routeHref("commands"), label: "Comandos" },
  { href: routeHref("agent"), label: "Agente IA" },
  { href: routeHref("docs", "inicio"), label: "Documentação" },
  { href: routeHref("changelog"), label: "Changelog" },
  { href: ACE_META.repoUrl, label: "GitHub", external: true },
  { href: ACE_META.licenseUrl, label: ACE_META.licenseName, external: true },
];

export function SiteShell({
  route,
  dark,
  onToggleTheme,
  children,
}: SiteShellProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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
                width={30}
                height={30}
                className="size-8 shrink-0"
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
              {dark ? "Claro" : "Escuro"}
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
              Adicionar ao Fluxer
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
              {HEADER_NAV_ITEMS.map((item) => (
                <ListItem
                  key={item.id}
                  title={item.label}
                  href={routeHref(item.id)}
                />
              ))}
              <ListItem title="Changelog" href={routeHref("changelog")} />
            </List>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <div className="flex-1">{children}</div>

      <footer className="mt-20 w-full border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <img
              src="./assets/expressions/ace-02-feliz.png"
              alt=""
              width={32}
              height={32}
              className="size-8 shrink-0"
            />
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-fg">
                {ACE_META.name} para Fluxer
              </span>
              <span className="text-xs text-fg-2">
                {ACE_META.version}, {ACE_META.framework}
              </span>
            </div>
          </div>

          <nav
            aria-label="Links do rodapé"
            className="flex flex-wrap items-center gap-x-5 gap-y-2"
          >
            {FOOTER_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.href}
                target={link.external ? "_blank" : undefined}
                rel={link.external ? "noreferrer" : undefined}
                className="rounded-sm text-sm text-fg-2 hover:text-fg"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
