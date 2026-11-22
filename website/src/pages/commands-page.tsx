import { useMemo, useState } from "react";
import { Filter, Icon, Search } from "@/components/lime/icon";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import { Chip } from "@/components/lime/ui/chip";
import {
  Empty,
  EmptyActions,
  EmptyDescription,
  EmptyIcon,
  EmptyTitle,
} from "@/components/lime/ui/empty";
import { Input } from "@/components/lime/ui/input";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/lime/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/lime/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/lime/ui/tooltip";
import {
  ACE_COMMANDS,
  COMMAND_CATEGORIES,
  type AceCommand,
  type CommandCategory,
} from "@/data/ace";

const SCOPES: readonly AceCommand["scope"][] = ["Servidor", "Servidor e DM"];

function categoryVariant(category: CommandCategory): "neutral" | "outline" | "accent" {
  if (category === "Moderação") return "accent";
  if (category === "Informações") return "outline";
  return "neutral";
}

export function CommandsPage() {
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<CommandCategory[]>([]);
  const [scopes, setScopes] = useState<AceCommand["scope"][]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ACE_COMMANDS.filter((cmd) => {
      if (categories.length > 0 && !categories.includes(cmd.category)) {
        return false;
      }
      if (scopes.length > 0 && !scopes.includes(cmd.scope)) {
        return false;
      }
      if (!q) return true;
      return (
        cmd.name.toLowerCase().includes(q) ||
        cmd.usage.toLowerCase().includes(q) ||
        cmd.description.toLowerCase().includes(q) ||
        cmd.category.toLowerCase().includes(q) ||
        cmd.aliases.some((alias) => alias.toLowerCase().includes(q)) ||
        (cmd.permission?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [query, categories, scopes]);

  const activeFiltersCount = categories.length + scopes.length;
  const anyFilter = query.trim().length > 0 || activeFiltersCount > 0;

  const toggleCategory = (cat: CommandCategory, pressed: boolean) => {
    setCategories((prev) =>
      pressed ? [...prev, cat] : prev.filter((item) => item !== cat),
    );
  };

  const toggleScope = (scope: AceCommand["scope"], pressed: boolean) => {
    setScopes((prev) =>
      pressed ? [...prev, scope] : prev.filter((item) => item !== scope),
    );
  };

  const clearFilters = () => {
    setQuery("");
    setCategories([]);
    setScopes([]);
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      <section className="flex flex-col gap-2">
        <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
          Comandos do Ace
        </h1>
        <p className="max-w-prose text-base text-fg-2">
          Todos os {ACE_COMMANDS.length} comandos disponíveis. O prefixo padrão
          é <span className="font-mono">a.</span> e pode ser trocado em cada
          servidor com <span className="font-mono">a.setprefix</span>.
        </p>
      </section>

      <section className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 sm:max-w-md">
          <Input
            type="search"
            aria-label="Buscar comando"
            value={query}
            onValueChange={setQuery}
            placeholder="Buscar comando..."
          />
        </div>

        <Button
          variant={activeFiltersCount > 0 ? "secondary" : "outline"}
          size="icon"
          aria-label={
            activeFiltersCount > 0
              ? `Abrir filtros (${activeFiltersCount} ativos)`
              : "Abrir filtros"
          }
          title="Filtrar comandos"
          onClick={() => setFiltersOpen(true)}
        >
          <Icon icon={Filter} size={16} />
        </Button>

        {anyFilter && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Limpar
          </Button>
        )}
      </section>

      <section className="flex flex-col gap-4">
        {filtered.length === 0 ? (
          <Empty>
            <EmptyIcon>
              <Icon icon={Search} size={24} />
            </EmptyIcon>
            <EmptyTitle>Nenhum comando encontrado</EmptyTitle>
            <EmptyDescription>
              Limpe os filtros para mostrar todos os {ACE_COMMANDS.length}{" "}
              comandos.
            </EmptyDescription>
            <EmptyActions>
              <Button variant="ghost" onClick={clearFilters}>
                Limpar filtros
              </Button>
            </EmptyActions>
          </Empty>
        ) : (
          <TooltipProvider delay={150}>
            <div className="overflow-hidden rounded-panel border border-line bg-page">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col" className="ps-5">
                      Uso
                    </TableHead>
                    <TableHead scope="col">Categoria</TableHead>
                    <TableHead scope="col">Descrição</TableHead>
                    <TableHead scope="col">Permissão</TableHead>
                    <TableHead scope="col" className="pe-5 text-end">
                      Aliases
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((cmd) => (
                    <TableRow key={cmd.id}>
                      <TableCell className="ps-5 font-mono font-medium whitespace-nowrap text-fg">
                        {cmd.usage}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={categoryVariant(cmd.category)}>
                          {cmd.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-60 text-fg-2">
                        {cmd.description}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-fg-2">
                        {cmd.permission ?? "Livre"}
                      </TableCell>
                      <TableCell className="pe-5 text-end whitespace-nowrap text-fg-2">
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`${cmd.aliases.length} aliases de ${cmd.name}`}
                                className="font-mono underline decoration-dotted underline-offset-4"
                              />
                            }
                          >
                            {cmd.aliases.length}
                          </TooltipTrigger>
                          <TooltipContent
                            side="left"
                            align="center"
                            className="max-w-72 font-mono text-xs leading-normal"
                          >
                            {cmd.aliases.join(", ")}
                          </TooltipContent>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TooltipProvider>
        )}
      </section>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Filtrar comandos</SheetTitle>
            <SheetDescription>
              Escolha uma categoria ou onde o comando funciona.
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="flex flex-col gap-6">
            <div className="flex flex-col gap-2.5">
              <span className="text-xs font-medium text-fg-3">Categoria</span>
              <div
                role="group"
                aria-label="Filtrar por categoria"
                className="flex flex-wrap items-center gap-2"
              >
                {COMMAND_CATEGORIES.map((category) => (
                  <Chip
                    key={category}
                    pressed={categories.includes(category)}
                    onPressedChange={(pressed) =>
                      toggleCategory(category, pressed)
                    }
                  >
                    {category}
                  </Chip>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className="text-xs font-medium text-fg-3">
                Onde funciona
              </span>
              <div
                role="group"
                aria-label="Filtrar por escopo"
                className="flex flex-wrap items-center gap-2"
              >
                {SCOPES.map((scope) => (
                  <Chip
                    key={scope}
                    pressed={scopes.includes(scope)}
                    onPressedChange={(pressed) => toggleScope(scope, pressed)}
                  >
                    {scope}
                  </Chip>
                ))}
              </div>
            </div>
          </SheetBody>
          <SheetFooter>
            {activeFiltersCount > 0 && (
              <Button
                variant="ghost"
                onClick={() => {
                  setCategories([]);
                  setScopes([]);
                }}
              >
                Limpar filtros
              </Button>
            )}
            <SheetClose render={<Button variant="solid" />}>
              Aplicar
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </main>
  );
}
