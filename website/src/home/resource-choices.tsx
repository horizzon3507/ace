import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Hash, Search, Volume2, X } from "./ui-icons";
import "./resource-choices.css";

type Resource = {
  name: string;
  position: number;
  type?: number;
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
  placeholder?: string;
};

const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const collator = new Intl.Collator("pt-BR", { numeric: true });
const POPUP_GAP = 6;
const VIEWPORT_PAD = 12;

export function ResourceChoices({ ids, selected, label, roles, channels, toggle, limit, clearLabel, placeholder }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const positioner = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const popupId = `resource-popup-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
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

  const place = () => {
    const anchor = trigger.current;
    const pos = positioner.current;
    const panel = popup.current;
    if (!anchor || !pos || !panel) return;
    const rect = anchor.getBoundingClientRect();
    const viewportW = document.documentElement.clientWidth;
    const viewportH = window.innerHeight;
    const availableWidth = Math.max(0, viewportW - VIEWPORT_PAD * 2);
    pos.style.setProperty("--anchor-width", `${rect.width}px`);
    pos.style.setProperty("--anchor-height", `${rect.height}px`);
    pos.style.setProperty("--available-width", `${availableWidth}px`);
    pos.style.setProperty("--available-height", `${Math.max(0, viewportH - VIEWPORT_PAD * 2)}px`);
    const naturalHeight = panel.getBoundingClientRect().height;
    const spaceBelow = viewportH - rect.bottom - POPUP_GAP - VIEWPORT_PAD;
    const spaceAbove = rect.top - POPUP_GAP - VIEWPORT_PAD;
    const side = spaceBelow >= naturalHeight || spaceBelow >= spaceAbove ? "bottom" : "top";
    const availableHeight = Math.max(0, side === "bottom" ? spaceBelow : spaceAbove);
    pos.style.setProperty("--available-height", `${availableHeight}px`);
    const box = panel.getBoundingClientRect();
    const left = Math.min(Math.max(VIEWPORT_PAD, rect.left), Math.max(VIEWPORT_PAD, viewportW - VIEWPORT_PAD - box.width));
    const top = side === "top"
      ? Math.max(VIEWPORT_PAD, rect.top - POPUP_GAP - box.height)
      : Math.min(viewportH - VIEWPORT_PAD - box.height, rect.bottom + POPUP_GAP);
    pos.dataset.side = side;
    pos.dataset.align = "start";
    pos.style.transformOrigin = side === "top" ? "0% calc(100% + 6px)" : "0% -6px";
    pos.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    input.current?.focus({ preventScroll: true });
    const onMove = () => place();
    const panel = popup.current;
    const anchor = trigger.current;
    const observer = panel ? new ResizeObserver(onMove) : null;
    if (panel && observer) observer.observe(panel);
    if (anchor && observer) observer.observe(anchor);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (popup.current?.contains(target) || trigger.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const closeAndFocus = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Tab") {
      const root = popup.current;
      if (!root) return;
      const focusables = [...root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )];
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === root)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button:enabled") ?? []);
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    if (current >= 0 && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      buttons[event.key === "Home" ? 0 : buttons.length - 1]?.focus();
      return;
    }
    if (event.key === "Enter" && event.target === input.current) {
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
    if (!roles) {
      const type = channels?.get(id)?.type;
      return type === 2 || type === 13 ? <Volume2 size={16} /> : <Hash size={16} />;
    }
    const color = roles.get(id)?.color;
    return <i style={{ backgroundColor: color ? `#${color.toString(16).padStart(6, "0")}` : undefined }} />;
  }

  const container = open ? (document.querySelector<HTMLElement>(".dashboard-home-scope") ?? document.body) : null;
  const selectionLabel = chosen.length === 1 ? name(chosen[0]) : chosen.length
    ? `${chosen.length} ${roles ? "cargos" : "canais"} selecionados`
    : placeholder ?? clearLabel ?? (roles ? "Selecionar cargo" : "Selecionar canal");

  return (
    <div className="resource-field">
      <button
        ref={trigger}
        type="button"
        className="resource-trigger"
        aria-label={`${label}: ${selectionLabel}${limit ? ` ${chosen.length}/${limit}` : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        data-popup-open={open ? "" : undefined}
        onClick={() => {
          setOpen(!open);
          if (!open) setQuery("");
        }}
      >
        {chosen.length === 1 && marker(chosen[0])}
        <span>{selectionLabel}</span>
        {limit && <small> {chosen.length}/{limit}</small>}
        <ChevronDown size={16} />
      </button>
      {open && container && createPortal(
        <div
          ref={positioner}
          className="resource-position"
          role="presentation"
          data-open=""
          data-side="bottom"
          data-align="start"
          data-instant="click"
        >
          <div
            ref={popup}
            id={popupId}
            className="resource-popup"
            role="dialog"
            tabIndex={-1}
            aria-label={label}
            onKeyDown={navigate}
          >
            <label>
              <Search size={16} />
              <input
                ref={input}
                type="search"
                placeholder="Buscar por nome, categoria ou ID"
                aria-label={`Buscar em ${label}`}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  list.current?.scrollTo(0, 0);
                }}
              />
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
                          if (!limit) closeAndFocus();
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
              <button type="button" className="resource-clear" onClick={() => {
                toggle("");
                closeAndFocus();
              }}>
                {clearLabel ?? "Limpar seleção"}
              </button>
            )}
            {limit && (
              <footer>
                <span aria-live="polite">{full ? "Limite atingido" : `${chosen.length} de ${limit}`}</span>
                <button type="button" onClick={closeAndFocus}>Concluir</button>
              </footer>
            )}
          </div>
        </div>,
        container,
      )}
      {limit && chosen.length > 0 && <div className="resource-picked">
        {chosen.map(id => <button type="button" key={id} onClick={() => toggle(id)}
          aria-label={`Remover ${prefix}${name(id)} · ${label}`}>{marker(id)}<span>{name(id)}</span><X size={14} /></button>)}
      </div>}
    </div>
  );
}
