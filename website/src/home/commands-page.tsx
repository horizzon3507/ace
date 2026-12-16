import { useEffect, useMemo, useState } from "react";
import "./pages.css";
import {
  ACE_COMMANDS,
  COMMAND_CATEGORIES,
  COMMAND_CATEGORY_DESCRIPTIONS,
  type AceCommand,
  type CommandCategory,
} from "@/data/ace";
import { routeHref } from "@/lib/router";
import { SubpageHero } from "./subpage";

const SCOPES: readonly AceCommand["scope"][] = [
  "Servidor",
  "Servidor e DM",
];

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="7"
        cy="7"
        r="4.5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="m10.5 10.5 3 3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

const normalizeText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const categorySlug = (category: CommandCategory) =>
  normalizeText(category).replace(/[^a-z0-9]+/g, "-");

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

function CommandCategorySection({
  category,
  commands,
  forceOpen,
}: {
  readonly category: CommandCategory;
  readonly commands: readonly AceCommand[];
  readonly forceOpen: boolean;
}) {
  const headingId = `cmd-group-${categorySlug(category)}`;
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  return (
    <details
      className="cmd-group"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cmd-group-head" aria-labelledby={headingId}>
        <span className="cmd-group-heading">
          <span
            className="cmd-group-title"
            id={headingId}
            role="heading"
            aria-level={3}
          >
            {category}
          </span>
          <span className="cmd-group-desc">
            {COMMAND_CATEGORY_DESCRIPTIONS[category]}
          </span>
        </span>
        <span className="cmd-group-count">
          {commands.length} {commands.length === 1 ? "comando" : "comandos"}
        </span>
      </summary>
      <div
        className="cmd-table-wrap"
        role="region"
        aria-label={`Comandos de ${category}`}
        tabIndex={0}
      >
        <table className="cmd-table">
          <thead>
            <tr>
              <th scope="col">Nome</th>
              <th scope="col">Descrição</th>
              <th scope="col">Escopo</th>
              <th scope="col">Permissão</th>
              <th scope="col">Exemplo</th>
              <th scope="col">Aliases</th>
            </tr>
          </thead>
          <tbody>
            {commands.map((cmd) => (
              <tr key={cmd.id}>
                <th scope="row">
                  <a
                    className="cmd-name"
                    href={routeHref("docs", `cmd-${cmd.id}`)}
                  >
                    {cmd.name}
                  </a>
                  {cmd.usage !== cmd.name && (
                    <span className="cmd-usage">{cmd.usage}</span>
                  )}
                </th>
                <td>{cmd.description}</td>
                <td>{cmd.scope}</td>
                <td>{cmd.permission ?? "—"}</td>
                <td>
                  <code>{cmd.example}</code>
                </td>
                <td>{cmd.aliases.length > 0 ? cmd.aliases.join(", ") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export function CommandsPage() {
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

  const hasFilters = query.trim().length > 0 || categories.length > 0 || scopes.length > 0;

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
    <main id="conteudo" tabIndex={-1}>
      <SubpageHero
        seed={11}
        titleId="commands-title"
        kicker="Ace / Referência"
        title="Comandos"
        lede="Tudo o que o Ace responde no Fluxer, organizado em moderação, administração, configuração, informações e utilidades. Clique em um comando para abrir a referência completa na documentação."
        meta={
          <>
            <span>
              Prefixo padrão <code>a.</code>
            </span>
            <span>
              Troque com <code>a.setprefix</code>
            </span>
            <span>{ACE_COMMANDS.length} comandos</span>
          </>
        }
      />

      <div className="rails">
        <section
          className="page-section cmds-page"
          aria-labelledby="commands-catalog-title"
        >
          <div className="page-heading">
            <h2 id="commands-catalog-title">Catálogo</h2>
            <p>
              Busque pelo nome, argumento, descrição, categoria, escopo ou
              permissão. Os filtros ficam abertos e podem ser combinados.
            </p>
          </div>

          <div className="cmds-controls">
            <label className="cmds-search">
              <span className="sr-only">Buscar comando</span>
              <SearchIcon />
              <input
                type="search"
                value={query}
                placeholder="Buscar comando, argumento ou permissão..."
                autoComplete="off"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>

            <div className="cmds-filter-bar">
              <div
                className="cmds-filter-group"
                role="group"
                aria-label="Filtrar por categoria"
              >
                <span className="cmds-filter-label">Categoria</span>
                <div className="cmds-chips">
                  {COMMAND_CATEGORIES.map((category) => (
                    <button
                      key={category}
                      type="button"
                      className="cmds-chip"
                      aria-pressed={categories.includes(category)}
                      onClick={() => toggleCategory(category)}
                    >
                      {category}
                      <span className="cmds-chip-count">
                        {categoryCounts.get(category) ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div
                className="cmds-filter-group"
                role="group"
                aria-label="Filtrar por onde funciona"
              >
                <span className="cmds-filter-label">Onde funciona</span>
                <div className="cmds-chips">
                  {SCOPES.map((scope) => (
                    <button
                      key={scope}
                      type="button"
                      className="cmds-chip"
                      aria-pressed={scopes.includes(scope)}
                      onClick={() => toggleScope(scope)}
                    >
                      {scope}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="cmds-status">
              <span aria-live="polite">{countLabel}</span>
              {hasFilters && (
                <button
                  type="button"
                  className="cmds-clear"
                  onClick={clearFilters}
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="cmds-empty" role="status">
              <p className="cmds-empty-title">Nenhum comando encontrado.</p>
              <p>
                Tente outro termo ou limpe os filtros para ver os{" "}
                {ACE_COMMANDS.length} comandos.
              </p>
              <button
                type="button"
                className="cmds-clear cmds-empty-action"
                onClick={clearFilters}
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="cmd-groups">
              {grouped.map(({ category, commands }) => (
                <CommandCategorySection
                  key={category}
                  category={category}
                  commands={commands}
                  forceOpen={hasFilters}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
