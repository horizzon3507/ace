import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "@base-ui/react/popover";
import { Check, ChevronDown, Hash, Search, X } from "lucide-react";
import "./resource-choices.css";

type Resource = {
  name: string;
  position: number;
  category?: string;
  categoryPosition?: number;
  parentID?: string;
  color?: number;
  hoist?: boolean;
  reason?: string;
};

type Props = {
  ids: readonly string[];
  selected: readonly string[];
  label: string;
  roles?: ReadonlyMap<string, Resource>;
  channels?: ReadonlyMap<string, Resource>;
  toggle: (id: string) => void;
  limit?: number;
  clearLabel?: string;
};

const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const collator = new Intl.Collator("pt-BR", { numeric: true });

export function ResourceChoices({ ids, selected, label, roles, channels, toggle, limit, clearLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const resources = roles ?? channels!;
  const chosen = selected.filter(Boolean);
  const full = limit !== undefined && chosen.length >= limit;
  const prefix = roles ? "@" : "#";
  const name = (id: string) => resources.get(id)?.name ?? id.replace(/^[@#]/, "");
  const search = normalize(query.trim().replace(/^[@#]/, ""));
  const groups = useMemo(() => {
    if (!open) return [];
    const grouped = new Map<string, { title: string; items: string[] }>();
    const sorted = [...ids].sort((a, b) => {
      const x = resources.get(a);
      const y = resources.get(b);
      if (!x || !y) return Number(Boolean(y)) - Number(Boolean(x));
      return (roles ? y.position - x.position :
        (x.categoryPosition ?? -1) - (y.categoryPosition ?? -1) || x.position - y.position)
        || collator.compare(x.name, y.name);
    });
    for (const id of sorted) {
      const item = resources.get(id);
      const title = !item ? "Por ID" : item.category || (roles
        ? item.hoist ? "Destacados" : "Cargos"
        : "Sem categoria");
      if (search && !normalize(`${title} ${item?.name ?? ""} ${id}`).includes(search)) continue;
      const key = item?.parentID || title;
      if (!grouped.has(key)) grouped.set(key, { title, items: [] });
      grouped.get(key)!.items.push(id);
    }
    return [...grouped.entries()];
  }, [ids, resources, roles, search, open]);

  function navigate(event: KeyboardEvent) {
    const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button:enabled") ?? []);
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    if (event.key === "Enter" && current === -1) {
      event.preventDefault();
      buttons[0]?.click();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const next = event.key === "ArrowDown" ? current + 1 : current < 0 ? buttons.length - 1 : current - 1;
    (buttons[next] ?? input.current)?.focus();
  }

  function marker(id: string) {
    if (!roles) return <Hash size={16} />;
    const color = roles.get(id)?.color;
    return <i style={{ backgroundColor: color ? `#${color.toString(16).padStart(6, "0")}` : undefined }} />;
  }

  return (
    <div className="resource-field">
      <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (next) setQuery(""); }}>
        <Popover.Trigger className="resource-trigger" aria-label={label}>
          {chosen.length === 1 && marker(chosen[0])}
          <span>{chosen.length === 1 ? name(chosen[0]) : chosen.length
            ? `${chosen.length} ${roles ? "cargos" : "canais"} selecionados`
            : clearLabel ?? (roles ? "Selecionar cargo" : "Selecionar canal")}</span>
          {limit && <small>{chosen.length}/{limit}</small>}
          <ChevronDown size={16} />
        </Popover.Trigger>
        <Popover.Portal container={document.querySelector<HTMLElement>(".dashboard-home-scope")}>
          <Popover.Positioner className="resource-position" sideOffset={6} align="start" collisionPadding={12}>
            <Popover.Popup className="resource-popup" initialFocus={input} aria-label={label} onKeyDown={navigate}>
              <label>
                <Search size={16} />
                <input ref={input} type="search" placeholder="Buscar por nome, categoria ou ID"
                  aria-label={`Buscar em ${label}`} value={query} onChange={(e) => {
                    setQuery(e.target.value);
                    list.current?.scrollTo(0, 0);
                  }} />
              </label>
              <div ref={list} className="resource-list">
                {!groups.length && <p role="status">Nenhum resultado</p>}
                {groups.map(([key, group]) => (
                  <section key={key} aria-label={group.title}>
                    <h3>{group.title}<small>{group.items.length}</small></h3>
                    {group.items.map((id) => {
                      const checked = chosen.includes(id);
                      const reason = resources.get(id)?.reason;
                      return (
                        <button type="button" key={id} aria-pressed={checked} title={`${name(id)} · ${id}`}
                          disabled={Boolean(full || reason) && !checked} onClick={() => {
                            toggle(id);
                            if (!limit) setOpen(false);
                          }}>
                          {marker(id)}<span>{name(id)}</span>
                          {reason && <small>{reason}</small>}
                          {checked && <Check size={16} />}
                        </button>
                      );
                    })}
                  </section>
                ))}
              </div>
              {!limit && chosen.length > 0 && (
                <button type="button" className="resource-clear" onClick={() => { toggle(""); setOpen(false); }}>
                  {clearLabel ?? "Limpar seleção"}
                </button>
              )}
              {limit && <footer><span aria-live="polite">{full ? "Limite atingido" : `${chosen.length} de ${limit}`}</span>
                <Popover.Close>Concluir</Popover.Close>
              </footer>}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {limit && chosen.length > 0 && <div className="resource-picked">
        {chosen.map(id => <button type="button" key={id} onClick={() => toggle(id)}
          aria-label={`Remover ${prefix}${name(id)} · ${label}`}>{marker(id)}<span>{name(id)}</span><X size={14} /></button>)}
      </div>}
    </div>
  );
}
