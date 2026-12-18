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

const categorySlug = (category: CommandCategory) =>
  normalizeText(category).replace(/[^a-z0-9]+/g, "-");

export const commandCategoryId = (category: CommandCategory) =>
  `comandos-${categorySlug(category)}`;

const groups = COMMAND_CATEGORIES.map((category) => ({
  category,
  commands: ACE_COMMANDS.filter((cmd) => cmd.category === category),
}));

const searchFields = new Map(ACE_COMMANDS.map((cmd) => [cmd, [
  cmd.name, cmd.usage, cmd.description, cmd.category, cmd.scope,
  ...cmd.aliases, cmd.permission ?? "",
].map(normalizeText)]));

function CommandGroup({ category, commands, forceOpen, docs }: {
  readonly category: CommandCategory;
  readonly commands: readonly AceCommand[];
  readonly forceOpen: boolean;
  readonly docs: boolean;
}) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);

  const group = docs ? "docs-catalog-category" : "cmd-group";
  const headingId = docs ? undefined : `cmd-group-${categorySlug(category)}`;
  const NameCell = docs ? "td" : "th";
  return (
    <details
      className={group}
      id={docs ? commandCategoryId(category) : undefined}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className={docs ? undefined : "cmd-group-head"} aria-labelledby={headingId}>
        <span className={`${group}-heading`}>
          <span className={`${group}-title`} id={headingId} role="heading" aria-level={docs ? 2 : 3}>
            {category}
          </span>
          <span className={`${group}-desc`}>{COMMAND_CATEGORY_DESCRIPTIONS[category]}</span>
        </span>
        <span className={docs ? "docs-catalog-count" : "cmd-group-count"}>
          {commands.length} {commands.length === 1 ? "comando" : "comandos"}
        </span>
      </summary>
      <div className={docs ? "docs-table-wrap" : "cmd-table-wrap"} role="region" aria-label={`Comandos de ${category}`} tabIndex={0}>
        <table className={docs ? "docs-table docs-catalog-table" : "cmd-table"}>
          {docs && <caption>Comandos de {category}</caption>}
          <thead>
            <tr>
              <th scope="col">Nome</th>
              <th scope="col">Descrição</th>
              <th scope="col">{docs ? "Onde funciona" : "Escopo"}</th>
              <th scope="col">{docs ? "Permissão necessária" : "Permissão"}</th>
              <th scope="col">Exemplo</th>
              <th scope="col">Aliases</th>
            </tr>
          </thead>
          <tbody>
            {commands.map((cmd) => (
              <tr key={cmd.id}>
                <NameCell className={docs ? "docs-table-key" : undefined} scope={docs ? undefined : "row"}>
                  <a className={docs ? "docs-cmd-name" : "cmd-name"} href={routeHref("docs", `cmd-${cmd.id}`)}>
                    {cmd.name}
                  </a>
                  {cmd.usage !== cmd.name && (
                    <span className={docs ? "docs-cmd-usage" : "cmd-usage"}>{cmd.usage}</span>
                  )}
                </NameCell>
                <td>{cmd.description}</td>
                <td>{cmd.scope}</td>
                <td>{cmd.permission ?? "—"}</td>
                <td><code>{cmd.example}</code></td>
                <td>{cmd.aliases.length > 0 ? cmd.aliases.join(", ") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function toggle<T>(values: T[], item: T) {
  if (values.includes(item)) return values.filter((value) => value !== item);
  return [...values, item];
}

export function CommandCatalog({ docs = false }: { readonly docs?: boolean }) {
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<CommandCategory[]>([]);
  const [scopes, setScopes] = useState<AceCommand["scope"][]>([]);
  const term = normalizeText(query.trim());
  const hasFilters = !!term || categories.length > 0 || scopes.length > 0;
  const filtered = useMemo(() => {
    if (!hasFilters) return groups;
    const results = [];
    for (const group of groups) {
      if (categories.length && !categories.includes(group.category)) continue;
      const commands = group.commands.filter((cmd) =>
        (!scopes.length || scopes.includes(cmd.scope)) &&
        (!term || searchFields.get(cmd)!.some((field) => field.includes(term))),
      );
      if (commands.length) results.push({ category: group.category, commands });
    }
    return results;
  }, [term, categories, scopes, hasFilters]);
  const count = filtered.reduce((sum, group) => sum + group.commands.length, 0);
  const css = docs ? "docs-catalog" : "cmds";
  const clearFilters = () => {
    setQuery("");
    setCategories([]);
    setScopes([]);
  };

  return (
    <>
      <div className={`${css}-controls`}>
        <label className={`${css}-search`}>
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
        <div className={docs ? "docs-catalog-filter-row" : "cmds-filter-bar"}>
          <div className={docs ? "docs-catalog-filter" : "cmds-filter-group"} role="group" aria-label="Filtrar por categoria">
            <span className={`${css}-filter-label`}>Categoria</span>
            <div className={`${css}-chips`}>
              {groups.map(({ category, commands }) => (
                <button
                  key={category}
                  type="button"
                  className={`${css}-chip`}
                  aria-pressed={categories.includes(category)}
                  onClick={() => setCategories((current) => toggle(current, category))}
                >
                  {category}
                  <span className={`${css}-chip-count`}>{commands.length}</span>
                </button>
              ))}
            </div>
          </div>
          <div className={docs ? "docs-catalog-filter" : "cmds-filter-group"} role="group" aria-label="Filtrar por onde funciona">
            <span className={`${css}-filter-label`}>Onde funciona</span>
            <div className={`${css}-chips`}>
              {SCOPES.map((scope) => (
                <button
                  key={scope}
                  type="button"
                  className={`${css}-chip`}
                  aria-pressed={scopes.includes(scope)}
                  onClick={() => setScopes((current) => toggle(current, scope))}
                >
                  {scope}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className={`${css}-status`}>
          <span aria-live="polite">{hasFilters && `${count} de `}{ACE_COMMANDS.length} comandos</span>
          {hasFilters && (
            <button type="button" className={`${css}-clear`} onClick={clearFilters}>Limpar filtros</button>
          )}
        </div>
      </div>
      {count === 0 ? (
        <div className={`${css}-empty`} role="status">
          <p className={`${css}-empty-title`}>Nenhum comando encontrado.</p>
          <p>Tente outro termo ou limpe os filtros para ver os {ACE_COMMANDS.length} comandos.</p>
          <button type="button" className={docs ? "docs-catalog-clear" : "cmds-clear cmds-empty-action"} onClick={clearFilters}>
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className={docs ? "docs-catalog-categories" : "cmd-groups"}>
          {filtered.map(({ category, commands }) => (
            <CommandGroup key={category} category={category} commands={commands} forceOpen={hasFilters} docs={docs} />
          ))}
        </div>
      )}
    </>
  );
}
