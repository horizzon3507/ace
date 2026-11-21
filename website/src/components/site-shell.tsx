import { useEffect, useState, type ReactNode } from "react";
import { Asleep, Icon, Light, Menu } from "@/components/lime/icon";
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
  { id: "agent", label: "Agente IA" },
  { id: "docs", label: "Docs" },
];

const FOOTER_COLUMNS: readonly FooterColumn[] = [
  {
    title: "Explorar",
    links: [
      { href: routeHref("home"), label: "Início" },
      { href: routeHref("commands"), label: "Comandos" },
      { href: routeHref("agent"), label: "Agente IA" },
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
      { href: ACE_META.inviteUrl, label: "Adicionar ao Fluxer", external: true },
      { href: ACE_META.repoUrl, label: "Código no GitHub", external: true },
      {
        href: ACE_META.licenseUrl,
        label: `Licença ${ACE_META.licenseName}`,
        external: true,
      },
    ],
  },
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
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
              title={dark ? "Tema claro" : "Tema escuro"}
              onClick={onToggleTheme}
            >
              <Icon icon={dark ? Light : Asleep} size={16} />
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
              <ListItem title="Novidades" href={routeHref("changelog")} />
            </List>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <div className="flex-1">{children}</div>

      <footer className="mt-24 w-full border-t border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
            <div className="flex flex-col items-start gap-4 md:col-span-5">
              <a
                href={routeHref("home")}
                className="flex items-center gap-3 rounded-control text-fg"
              >
                <img
                  src="./assets/expressions/ace-02-feliz.png"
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
                    rel="noreferrer"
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
                          className="inline-flex min-h-6 items-center rounded-sm text-sm text-fg-2 hover:text-fg"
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
            <span>Ace, feito para comunidades no Fluxer.</span>
            <span>Versão 1.0 Canary, código aberto ({ACE_META.licenseName})</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
