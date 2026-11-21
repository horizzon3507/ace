import { Avatar } from "@/components/quartz/ui/avatar";
import { Badge } from "@/components/quartz/ui/badge";
import { Button } from "@/components/quartz/ui/button";
import { ACE_META } from "@/data/ace";

type SiteHeaderProps = {
  readonly dark: boolean;
  readonly onToggleTheme: () => void;
};

const NAV_LINKS = [
  { href: "#inicio", label: "Início" },
  { href: "#comandos", label: "Comandos" },
  { href: "#agente", label: "Agente IA" },
  { href: "#instalar", label: "Instalar" },
] as const;

export function SiteHeader({ dark, onToggleTheme }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-(--z-above) flex h-(--topbar) w-full shrink-0 items-center bg-page rule-row-frame">
      <div className="mx-auto flex w-full max-w-(--container) items-center justify-between gap-4 px-(--gutter-sm) sm:px-(--gutter)">
        <a
          href="#inicio"
          className="flex min-w-0 items-center gap-2 rounded-soft text-text-1"
        >
          <Avatar
            type="source"
            size="sm"
            src="./assets/ace.svg"
            name={ACE_META.name}
            decorative
          />
          <span className="type-label text-text-1">{ACE_META.name}</span>
          <Badge size="sm" className="hidden sm:inline-flex">
            {ACE_META.version}
          </Badge>
        </a>

        <div className="flex items-center gap-1 sm:gap-2">
          <nav aria-label="Navegação principal" className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((item) => (
              <Button
                key={item.href}
                variant="ghost"
                size="sm"
                render={<a href={item.href} />}
                nativeButton={false}
              >
                {item.label}
              </Button>
            ))}
          </nav>

          <Button
            variant="secondary"
            size="sm"
            onClick={onToggleTheme}
          >
            {dark ? "Usar tema claro" : "Usar tema escuro"}
          </Button>
        </div>
      </div>
    </header>
  );
}
