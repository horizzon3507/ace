import { useEffect, useMemo, useState } from "react";
import {
  ACE_COMMANDS,
  COMMAND_CATEGORIES,
  COMMAND_CATEGORY_DESCRIPTIONS,
  type AceCommand,
  type CommandCategory,
} from "@/data/ace";
import { routeHref } from "@/lib/router";
import { Search } from "./ui-icons";

const SCOPES: readonly AceCommand["scope"][] = ["Servidor", "Servidor e DM"];

const normalizeText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export const commandCategoryId = (category: CommandCategory) =>
  `comandos-${normalizeText(category).replace(/[^a-z0-9]+/g, "-")}`;

function matchesQuery(cmd: AceCommand, query: string): boolean {
  const q = normalizeText(query.trim());
  if (!q) return true;
  return (
    normalizeText(cmd.name).includes(q) ||
    normalizeText(cmd.usage).includes(q) ||
    normalizeText(cmd.description).includes(q) ||
    normalizeText(cmd.category).includes(q) ||
    normalizeText(cmd.scope).includes(q) ||
    cmd.aliases.some((alias) => normalizeText(alias).includes(q)) ||
    (cmd.permission ? normalizeText(cmd.permission).includes(q) : false)
  );
}

function DocsCommandCategory({
  category,
  commands,
  forceOpen,
}: {
  readonly category: CommandCategory;
  readonly commands: readonly AceCommand[];
  readonly forceOpen: boolean;
}) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  return (
    <details
      className="docs-catalog-category"
      id={commandCategoryId(category)}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="docs-catalog-category-heading">
          <span
            className="docs-catalog-category-title"
            role="heading"
            aria-level={2}
          >
            {category}
          </span>
          <span className="docs-catalog-category-desc">
            {COMMAND_CATEGORY_DESCRIPTIONS[category]}
          </span>
        </span>
        <span className="docs-catalog-count">
          {commands.length} {commands.length === 1 ? "comando" : "comandos"}
        </span>
      </summary>
      <div
        className="docs-table-wrap"
        role="region"
        aria-label={`Comandos de ${category}`}
        tabIndex={0}
      >
        <table className="docs-table docs-catalog-table">
          <caption>Comandos de {category}</caption>
          <thead>
            <tr>
              <th scope="col">Nome</th>
              <th scope="col">Descrição</th>
              <th scope="col">Onde funciona</th>
              <th scope="col">Permissão necessária</th>
              <th scope="col">Exemplo</th>
              <th scope="col">Aliases</th>
            </tr>
          </thead>
          <tbody>
            {commands.map((cmd) => (
              <tr key={cmd.id}>
                <td className="docs-table-key">
                  <a
                    className="docs-cmd-name"
                    href={routeHref("docs", `cmd-${cmd.id}`)}
                  >
                    {cmd.name}
                  </a>
                  {cmd.usage !== cmd.name && (
                    <span className="docs-cmd-usage">{cmd.usage}</span>
                  )}
                </td>
                <td>{cmd.description}</td>
                <td>{cmd.scope}</td>
                <td>{cmd.permission ?? "—"}</td>
                <td>
                  <code>{cmd.example}</code>
                </td>
                <td>
                  {cmd.aliases.length > 0 ? cmd.aliases.join(", ") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function DocsCommandsCatalog() {
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<CommandCategory[]>([]);
  const [scopes, setScopes] = useState<AceCommand["scope"][]>([]);

  const filtered = useMemo(
    () =>
      ACE_COMMANDS.filter((cmd) => {
        if (categories.length > 0 && !categories.includes(cmd.category)) {
          return false;
        }
        if (scopes.length > 0 && !scopes.includes(cmd.scope)) {
          return false;
        }
        return matchesQuery(cmd, query);
      }),
    [query, categories, scopes],
  );

  const grouped = useMemo(
    () =>
      COMMAND_CATEGORIES.map((category) => ({
        category,
        commands: filtered.filter((cmd) => cmd.category === category),
      })).filter((group) => group.commands.length > 0),
    [filtered],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<CommandCategory, number>();
    for (const cmd of ACE_COMMANDS) {
      counts.set(cmd.category, (counts.get(cmd.category) ?? 0) + 1);
    }
    return counts;
  }, []);

  const hasFilters =
    query.trim().length > 0 || categories.length > 0 || scopes.length > 0;

  const toggleCategory = (category: CommandCategory) => {
    setCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category],
    );
  };

  const toggleScope = (scope: AceCommand["scope"]) => {
    setScopes((current) =>
      current.includes(scope)
        ? current.filter((item) => item !== scope)
        : [...current, scope],
    );
  };

  const clearFilters = () => {
    setQuery("");
    setCategories([]);
    setScopes([]);
  };

  const countLabel = hasFilters
    ? `${filtered.length} de ${ACE_COMMANDS.length} comandos`
    : `${ACE_COMMANDS.length} comandos`;

  return (
    <div className="docs-catalog">
      <p className="docs-catalog-lead">
        Busque pelo nome, argumento, descrição, categoria, escopo ou permissão.
        Os filtros podem ser combinados e cada categoria abre ou fecha.
      </p>

      <details className="docs-catalog-help">
        <summary>Como ler os comandos</summary>
        <ul>
          <li>
            <strong>Prefixo:</strong> o <code>a.</code> antes do nome é o
            prefixo padrão. Se o servidor trocou, use o novo prefixo.
          </li>
          <li>
            <strong>&lt;obrigatório&gt;:</strong> você precisa substituir pelo
            seu dado, como <code>@usuario</code> ou um ID.
          </li>
          <li>
            <strong>[opcional]:</strong> pode informar ou deixar de fora.
          </li>
          <li>
            <strong>Onde funciona:</strong> <code>Servidor</code> só roda
            dentro de um servidor; <code>Servidor e DM</code> também funciona
            na mensagem direta.
          </li>
          <li>
            <strong>Permissão necessária:</strong> é a permissão que a pessoa
            precisa ter no Fluxer para usar o comando.
          </li>
          <li>
            <strong>Aliases:</strong> outros nomes que funcionam para o mesmo
            comando.
          </li>
        </ul>
      </details>

      <div className="docs-catalog-controls">
        <label className="docs-catalog-search">
          <span className="sr-only">Buscar comando</span>
          <Search size={16} />
          <input
            type="search"
            value={query}
            placeholder="Buscar comando, argumento ou permissão..."
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className="docs-catalog-filter-row">
          <div
            className="docs-catalog-filter"
            role="group"
            aria-label="Filtrar por categoria"
          >
            <span className="docs-catalog-filter-label">Categoria</span>
            <div className="docs-catalog-chips">
              {COMMAND_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  className="docs-catalog-chip"
                  aria-pressed={categories.includes(category)}
                  onClick={() => toggleCategory(category)}
                >
                  {category}
                  <span className="docs-catalog-chip-count">
                    {categoryCounts.get(category) ?? 0}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div
            className="docs-catalog-filter"
            role="group"
            aria-label="Filtrar por onde funciona"
          >
            <span className="docs-catalog-filter-label">Onde funciona</span>
            <div className="docs-catalog-chips">
              {SCOPES.map((scope) => (
                <button
                  key={scope}
                  type="button"
                  className="docs-catalog-chip"
                  aria-pressed={scopes.includes(scope)}
                  onClick={() => toggleScope(scope)}
                >
                  {scope}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="docs-catalog-status">
          <span aria-live="polite">{countLabel}</span>
          {hasFilters && (
            <button
              type="button"
              className="docs-catalog-clear"
              onClick={clearFilters}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="docs-catalog-empty" role="status">
          <p className="docs-catalog-empty-title">
            Nenhum comando encontrado.
          </p>
          <p>
            Tente outro termo ou limpe os filtros para ver os{" "}
            {ACE_COMMANDS.length} comandos.
          </p>
          <button
            type="button"
            className="docs-catalog-clear"
            onClick={clearFilters}
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="docs-catalog-categories">
          {grouped.map(({ category, commands }) => (
            <DocsCommandCategory
              key={category}
              category={category}
              commands={commands}
              forceOpen={hasFilters}
            />
          ))}
        </div>
      )}
    </div>
  );
}
