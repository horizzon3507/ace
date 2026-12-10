import { useMemo, useState } from "react";
import {
  ACE_COMMANDS,
  COMMAND_CATEGORIES,
  type AceCommand,
  type CommandCategory,
} from "@/data/ace";
import { routeHref } from "@/lib/router";
import { PageBand, SubpageHero } from "./subpage";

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

function matchesQuery(cmd: AceCommand, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    cmd.name.toLowerCase().includes(q) ||
    cmd.usage.toLowerCase().includes(q) ||
    cmd.description.toLowerCase().includes(q) ||
    cmd.category.toLowerCase().includes(q) ||
    cmd.scope.toLowerCase().includes(q) ||
    cmd.aliases.some((alias) => alias.toLowerCase().includes(q)) ||
    (cmd.permission?.toLowerCase().includes(q) ?? false)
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
        lede="Tudo o que o Ace responde no Fluxer: moderação, informações do servidor e utilidades. Clique em um comando para abrir a referência completa na documentação."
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
        <PageBand variant="fade-down" accent />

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
            <ul className="cmds-list">
              {filtered.map((cmd) => (
                <li className="cmd-row" key={cmd.id}>
                  <div className="cmd-row-head">
                    <a
                      className="cmd-name"
                      href={routeHref("docs", `cmd-${cmd.id}`)}
                    >
                      {cmd.usage}
                    </a>
                    <span className="cmd-badge">{cmd.category}</span>
                  </div>

                  <p className="cmd-desc">{cmd.description}</p>

                  <dl className="cmd-meta">
                    <div>
                      <dt>Escopo</dt>
                      <dd>{cmd.scope}</dd>
                    </div>
                    <div>
                      <dt>Permissão</dt>
                      <dd>{cmd.permission ?? "Livre"}</dd>
                    </div>
                    <div>
                      <dt>Aliases</dt>
                      <dd>{cmd.aliases.length}</dd>
                    </div>
                  </dl>

                  <details className="cmd-more">
                    <summary>Exemplo e aliases</summary>
                    <div className="cmd-detail">
                      <div className="cmd-detail-block">
                        <span className="cmd-detail-label">Exemplo</span>
                        <code className="cmd-example">{cmd.example}</code>
                      </div>
                      <div className="cmd-detail-block">
                        <span className="cmd-detail-label">Aliases</span>
                        <ul className="cmd-aliases">
                          {cmd.aliases.map((alias) => (
                            <li key={alias}>{alias}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
