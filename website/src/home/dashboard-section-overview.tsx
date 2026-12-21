import type { Dispatch, SetStateAction } from "react";
import {
  AUTOROLE_META, LOG_CATEGORIES, draftDestination, formatRemainingMs,
  type GuildResources, type GuildSettings, type PendingNewbiesInfo,
} from "@/home/dashboard-model";
import { guildHref } from "@/home/dashboard-navigation";
import { DashboardOverview } from "@/home/dashboard-overview";
import { useTickets } from "@/home/dashboard-section-tickets";

export function DashboardSectionOverview({ draft, setDraft, isLive, resourcesUnavailable, activeResources, activePendingNewbies, now, formatRoleLabel, formatChannelLabel }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
  readonly isLive: boolean;
  readonly resourcesUnavailable: boolean;
  readonly activeResources: GuildResources;
  readonly activePendingNewbies: PendingNewbiesInfo;
  readonly now: number;
  readonly formatRoleLabel: (id: string) => string;
  readonly formatChannelLabel: (id: string) => string;
}) {
  const { tickets, error } = useTickets(draft.id, isLive);
  const activeGroups = AUTOROLE_META.filter(({ key }) => {
    const roles = draft.autorole[key];
    return Array.isArray(roles) && roles.length > 0;
  });
  const groups = new Intl.ListFormat("pt-BR").format(activeGroups.map(({ title }) => title.toLocaleLowerCase()));
  const categories = LOG_CATEGORIES.filter(({ id }) =>
    draftDestination(draft.logs, id),
  ).length;
  const reactionMessages = Object.entries(draft.reactionRoles.messages);
  const reactionMappingCount = reactionMessages.reduce((total, [, panel]) => total + panel.entries.length, 0);
  const enabled = {
    ai: draft.ai.enabled,
    autorole: activeGroups.length > 0,
    newbie: draft.newbie.enabled && Boolean(draft.newbie.role.trim()),
    logs: draft.logs.enabled && categories > 0,
    reactionrole: reactionMappingCount > 0,
  };
  const aiCount = draft.ai.channels.length;
  const style = { padrao: "Padrão", tecnico: "Técnico", curto: "Curto" }[draft.ai.style];
  const nextExpiry = activePendingNewbies.entries.reduce((first, item) =>
    Math.min(first, item.expiresAt), Infinity);

  return (
    <DashboardOverview
      id={draft.id}
      prefix={draft.prefix}
      channels={resourcesUnavailable && isLive ? null : activeResources.channels.length}
      roles={resourcesUnavailable && isLive ? null : activeResources.roles.length}
      pending={activePendingNewbies.count}
      nextRemoval={Number.isFinite(nextExpiry) ? formatRemainingMs(nextExpiry, now) : undefined}
      items={{
        ai: {
          enabled: enabled.ai,
          summary: `${style} · ${draft.ai.cooldownSec}s entre respostas · ${aiCount ? aiCount === 1 ? "1 canal" : aiCount + " canais" : "todos os canais"}`,
          toggle: (checked) => setDraft({ ...draft, ai: { ...draft.ai, enabled: checked } }),
        },
        autorole: {
          enabled: enabled.autorole,
          summary: groups ? `Cargos para ${groups}` : "Defina os cargos de entrada",
        },
        newbie: {
          enabled: enabled.newbie,
          summary: draft.newbie.role.trim()
            ? `${formatRoleLabel(draft.newbie.role.trim())} por ${draft.newbie.duration}`
            : "Escolha um cargo temporário",
          toggle: (checked) => {
            setDraft({ ...draft, newbie: { ...draft.newbie, enabled: checked } });
            if (checked && !draft.newbie.role.trim()) window.location.hash = guildHref(draft.id, "newbie");
          },
        },
        logs: {
          enabled: enabled.logs,
          summary: categories
            ? `${draft.logs.channelId ? formatChannelLabel(draft.logs.channelId) : "Canais dedicados"} · ${categories} ${categories === 1 ? "categoria" : "categorias"}`
            : "Escolha os canais e eventos",
          toggle: (checked) => {
            setDraft({ ...draft, logs: { ...draft.logs, enabled: checked } });
            if (checked && !categories) window.location.hash = guildHref(draft.id, "logs");
          },
        },
        tickets: {
          enabled: tickets ? Boolean(tickets.roleId) : null,
          summary: tickets
            ? `${tickets.roleId ? formatRoleLabel(tickets.roleId) : "Novos tickets desativados"} · ${tickets.open.length === 1 ? "1 aberto" : `${tickets.open.length} abertos`}`
            : !isLive ? "Disponível após o login" : error || "Carregando tickets…",
        },
        metrics: {
          enabled: draft.metrics.enabled,
          summary: !draft.metrics.enabled ? "Coleta desativada" : draft.metrics.frequency === "off"
            ? "Coleta ativa" : draft.metrics.frequency === "weekly" ? "Retrospectiva semanal" : "Retrospectiva mensal",
        },
        activity: {
          enabled: draft.activityRoles.length > 0,
          summary: draft.activityRoles.length === 0 ? "Nenhuma regra configurada"
            : draft.activityRoles.length === 1 ? "1 regra" : `${draft.activityRoles.length} regras`,
        },
        reactionrole: {
          enabled: enabled.reactionrole,
          summary: reactionMappingCount
            ? `${reactionMessages.length} ${reactionMessages.length === 1 ? "painel" : "painéis"} · ${reactionMappingCount} ${reactionMappingCount === 1 ? "ligação" : "ligações"}`
            : "Nenhuma ligação configurada",
        },
      }}
    />
  );
}
