import { ChevronRight, Pencil } from "./ui-icons";
import { AceSwitch } from "@/brand/ace-ui";
import { guildHref, moduleGroups, modules, sections, type ModuleId } from "./dashboard-navigation";
import { AceIdleSvg } from "./ace-studio";

type ModuleSummary = {
  enabled: boolean | null;
  summary: string;
  toggle?: (checked: boolean) => void;
};

export function DashboardOverview({ id, items, channels, roles, prefix, pending, nextRemoval }: {
  id: string;
  items: Record<ModuleId, ModuleSummary>;
  channels: number | null;
  roles: number | null;
  prefix: string;
  pending: number;
  nextRemoval?: string;
}) {
  const available = modules.filter(key => items[key].enabled !== null);
  const count = available.filter(key => items[key].enabled).length;
  return (
    <div className="dash-summary">
      <dl className="dash-stats">
        <div>
          <dt>Módulos ativos</dt>
          <dd><span className="dash-count" key={count}>{count}</span><small> / {available.length}</small></dd>
        </div>
        <div>
          <dt>Canais de texto</dt>
          <dd>{channels ?? "—"}</dd>
        </div>
        <div>
          <dt>Cargos disponíveis</dt>
          <dd>{roles ?? "—"}</dd>
        </div>
        <div>
          <dt>Novatos na fila</dt>
          <dd>{pending}</dd>
        </div>
      </dl>
      <div className="dash-modules">
        {moduleGroups.map(({ label: group, ids }) => (
          <section key={group}>
            <h2>{group}</h2>
            <div className="dash-list">
              {ids.map((key) => {
                const { label, icon: Icon } = sections[key];
                const { enabled, summary, toggle } = items[key];
                return (
                  <div className="dash-row" key={key}>
                    <a href={guildHref(id, key)}>
                      <span className="dash-tile" data-module={key}><Icon size={24} /></span>
                      <span>
                        <strong>{label}</strong>
                        <span className="dash-detail">{summary}</span>
                      </span>
                      <ChevronRight size={16} />
                    </a>
                    {toggle
                      ? <AceSwitch checked={Boolean(enabled)} onCheckedChange={toggle} aria-label={`Ativar ${label}`} />
                      : enabled !== null && <span className="dash-state" data-active={enabled}>{enabled ? "Ativo" : "Inativo"}</span>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <section className="dash-extras">
        <h2>Atalhos</h2>
        <a href={guildHref(id, "general")} className="dash-extra">
          <strong>Prefixo de comandos <Pencil size={16} /></strong>
          <code>
            <AceIdleSvg size={28} decorative />
            <b>{prefix || "—"}</b>
          </code>
          <span>Alterar prefixo <ChevronRight size={16} /></span>
        </a>
        <a href={`${guildHref(id, "newbie")}/fila`} className="dash-extra">
          <strong>Remoção de cargos</strong>
          <p>{pending === 0 ? "Nenhum cargo de novato na fila" : (
            <>
              {pending} {pending === 1 ? "membro na fila" : "membros na fila"}
              {nextRemoval && <span>Próxima remoção {nextRemoval}</span>}
            </>
          )}</p>
          <span>Ver fila de novatos <ChevronRight size={16} /></span>
        </a>
      </section>
    </div>
  );
}
