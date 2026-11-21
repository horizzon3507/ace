import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/quartz/ui/badge";
import { Code } from "@/components/quartz/ui/code-block";
import { CopyButton } from "@/components/quartz/ui/copy-button";
import {
  FilterBar,
  FilterBarClear,
  FilterBarCount,
  FilterBarSearch,
  FilterBarSelect,
  useFilteredRows,
  type FilterOption,
} from "@/components/quartz/ui/filter-bar";
import {
  DataTable,
  TableEmpty,
  TableRowActions,
} from "@/components/quartz/ui/table";
import {
  ACE_COMMANDS,
  COMMAND_CATEGORIES,
  type AceCommand,
  type CommandCategory,
} from "@/data/ace";
import type { Kind } from "@/lib/quartz/kind";

const CATEGORY_KIND: Readonly<Record<CommandCategory, Kind>> = {
  Moderação: "run",
  Informações: "deploy",
  Utilidades: "key",
};

const SCOPES: readonly AceCommand["scope"][] = ["Servidor", "Servidor e DM"];

export function CommandsSection() {
  const [search, setSearch] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedScopes, setSelectedScopes] = useState<string[]>([]);

  const fields = useMemo(
    () => [
      { id: "category", value: (row: AceCommand) => row.category },
      { id: "scope", value: (row: AceCommand) => row.scope },
    ],
    [],
  );

  const filters = useMemo(
    () => ({
      category: selectedCategories,
      scope: selectedScopes,
    }),
    [selectedCategories, selectedScopes],
  );

  const { rows, counts } = useFilteredRows(ACE_COMMANDS, {
    search,
    fields,
    filters,
    match: (row, query) =>
      row.name.toLowerCase().includes(query) ||
      row.usage.toLowerCase().includes(query) ||
      row.description.toLowerCase().includes(query) ||
      row.category.toLowerCase().includes(query) ||
      (row.permission?.toLowerCase().includes(query) ?? false),
  });

  const categoryOptions = useMemo<FilterOption[]>(
    () =>
      COMMAND_CATEGORIES.map((category) => ({
        value: category,
        label: category,
        kind: CATEGORY_KIND[category],
        count: counts.category?.[category] ?? 0,
      })),
    [counts.category],
  );

  const scopeOptions = useMemo<FilterOption[]>(
    () =>
      SCOPES.map((scope) => ({
        value: scope,
        label: scope,
        count: counts.scope?.[scope] ?? 0,
      })),
    [counts.scope],
  );

  const anySet =
    search.trim().length > 0 ||
    selectedCategories.length > 0 ||
    selectedScopes.length > 0;

  const clearAll = () => {
    setSearch("");
    setSelectedCategories([]);
    setSelectedScopes([]);
  };

  const columns = useMemo<ColumnDef<AceCommand>[]>(
    () => [
      {
        accessorKey: "usage",
        header: "Comando",
        size: 240,
        meta: { mono: true },
        cell: ({ row }) => (
          <Code variant="plain">{row.original.usage}</Code>
        ),
      },
      {
        accessorKey: "category",
        header: "Categoria",
        size: 132,
        cell: ({ row }) => (
          <Badge
            kind={CATEGORY_KIND[row.original.category]}
            label={row.original.category}
          />
        ),
      },
      {
        accessorKey: "description",
        header: "Descrição",
        size: 360,
        cell: ({ row }) => (
          <span
            className="truncate text-text-2"
            title={row.original.description}
          >
            {row.original.description}
          </span>
        ),
      },
      {
        accessorKey: "permission",
        header: "Permissão",
        size: 170,
        meta: { hideBelow: 768 },
        cell: ({ row }) => (
          <span className="text-text-2">
            {row.original.permission ?? "Livre"}
          </span>
        ),
      },
      {
        accessorKey: "scope",
        header: "Escopo",
        size: 130,
        meta: { hideBelow: 1024 },
        cell: ({ row }) => (
          <span className="text-text-2">{row.original.scope}</span>
        ),
      },
    ],
    [],
  );

  return (
    <section id="comandos" aria-label="Catálogo de comandos do Ace">
      <DataTable
        aria-label="Comandos do Ace"
        title="Comandos"
        kind="run"
        columns={columns}
        data={rows}
        getRowId={(row) => row.id}
        rowActionsWidth={48}
        rowActions={(row) => (
          <TableRowActions>
            <CopyButton value={row.example} label={`exemplo ${row.name}`} />
          </TableRowActions>
        )}
        toolbar={() => (
          <FilterBar aria-label="Filtrar comandos do Ace">
            <FilterBarSearch
              value={search}
              onValueChange={setSearch}
              placeholder="Buscar comandos"
            />
            <FilterBarSelect
              label="Categoria"
              multiple
              options={categoryOptions}
              value={selectedCategories}
              onValueChange={setSelectedCategories}
            />
            <FilterBarSelect
              label="Escopo"
              multiple
              options={scopeOptions}
              value={selectedScopes}
              onValueChange={setSelectedScopes}
            />
            {anySet && <FilterBarClear onClick={clearAll} />}
            <FilterBarCount
              shown={rows.length}
              total={ACE_COMMANDS.length}
              noun="comandos"
            />
          </FilterBar>
        )}
        empty={
          <TableEmpty
            title={
              search.trim()
                ? "Nenhum comando corresponde à busca"
                : "Nenhum comando com os filtros atuais"
            }
            query={search.trim() || undefined}
          >
            Limpe os filtros na barra acima para listar todos os comandos.
          </TableEmpty>
        }
      />
    </section>
  );
}
