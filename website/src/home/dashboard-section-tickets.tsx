import { useCallback, useEffect, useState } from "react";
import {
  AceButton, AceCard, AceCardContent, AceCardDescription, AceCardHeader, AceCardTitle,
} from "@/brand/ace-ui";
import type { RoleChoiceMap } from "./dashboard-hooks";
import { ResourceChoices } from "./resource-choices";

type Tickets = {
  roleId: string | null;
  open: { channelId: string; userId: string; roleId: string; createdAt: number }[];
};

type Action = { open: true } | { roleId: string | null } | { channelId: string; confirm: true };

export function useTickets(guildId: string, isLive: boolean) {
  const [tickets, setTickets] = useState<Tickets | null>(null);
  const [busy, setBusy] = useState(isLive);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useCallback(async (action?: Action, signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    setNotice("");
    const opening = action && "open" in action;
    const closing = action && "channelId" in action;
    try {
      const response = await fetch(`/api/guilds/${guildId}/tickets${opening ? "/open" : closing ? "/close" : ""}`, {
        signal,
        credentials: "include",
        method: opening || closing ? "POST" : action ? "PUT" : "GET",
        headers: action ? { "content-type": "application/json" } : undefined,
        body: action && JSON.stringify(action),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Não foi possível atualizar os tickets.");
        return false;
      }
      setTickets(data);
      if (action) setNotice(opening ? "Seu ticket está na lista." : closing ? "Ticket fechado e canal excluído."
        : data.roleId ? "Cargo de suporte salvo." : "Novos tickets desativados.");
      return true;
    } catch {
      if (!signal?.aborted) setError("Não foi possível consultar o servidor. Atualize a lista e tente novamente.");
      return false;
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [guildId]);

  useEffect(() => {
    if (!isLive) return;
    const controller = new AbortController();
    void request(undefined, controller.signal);
    return () => controller.abort();
  }, [isLive, request]);

  return { tickets, busy, error, notice, request };
}

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

export function DashboardSectionTickets({ guildId, isLive, roleMap, formatRoleLabel, formatChannelLabel }: {
  guildId: string;
  isLive: boolean;
  roleMap: RoleChoiceMap;
  formatRoleLabel: (id: string) => string;
  formatChannelLabel: (id: string) => string;
}) {
  const { tickets, busy, error, notice, request } = useTickets(guildId, isLive);
  const [selection, setSelection] = useState<string>();
  if (!isLive) return <p>Entre com o Fluxer para gerenciar os tickets do servidor.</p>;
  const roleId = selection ?? tickets?.roleId;
  const save = async (id: string | null) => {
    if (await request({ roleId: id })) setSelection(undefined);
  };

  return (
    <div className="dash-stack dash-gap-4">
      {error && <p role="alert">{error}</p>}
      {busy || notice ? <p role="status">{busy ? "Atualizando tickets…" : notice}</p> : null}
      {!tickets && !busy && <AceButton variant="outline" onClick={() => void request()}>Tentar novamente</AceButton>}
      {tickets && <>
        <AceCard variant="outline" className="ace-card-pad-lg">
          <AceCardHeader>
            <AceCardTitle>Cargo de suporte</AceCardTitle>
            <AceCardDescription>
              {tickets.roleId ? `${formatRoleLabel(tickets.roleId)} atende os novos tickets.` : "Novos tickets desativados."}
              {" "}Trocar o cargo ou desativar a abertura não altera os canais existentes.
            </AceCardDescription>
          </AceCardHeader>
          <AceCardContent className="dash-stack dash-gap-3">
            {roleMap.size ? <div inert={busy}>
              <ResourceChoices label="Cargo de suporte" roles={roleMap} ids={[...roleMap.keys()]}
                selected={roleId ? [roleId] : []} toggle={setSelection} placeholder="Escolha um cargo" />
            </div> : <p className="dash-hint">Nenhum cargo disponível. Atualize o painel.</p>}
            <div className="dash-wrap">
              <AceButton disabled={busy || !roleId || roleId === tickets.roleId}
                onClick={() => roleId && void save(roleId)}>Salvar cargo</AceButton>
              {tickets.roleId && <AceButton variant="outline" disabled={busy}
                onClick={() => void save(null)}>Desativar novos tickets</AceButton>}
            </div>
          </AceCardContent>
        </AceCard>
        <AceCard variant="outline" className="ace-card-pad-lg">
          <AceCardHeader>
            <div className="dash-head-row">
              <AceCardTitle>Tickets abertos ({tickets.open.length})</AceCardTitle>
              <AceButton variant="outline" disabled={busy} onClick={() => void request()}>Atualizar lista</AceButton>
            </div>
          </AceCardHeader>
          <AceCardContent>
            {tickets.roleId && <AceButton disabled={busy} onClick={() => void request({ open: true })}>Abrir meu ticket</AceButton>}
            {!tickets.open.length ? <p className="dash-hint">Nenhum ticket aberto.</p> : (
              <ul className="dash-panel-list" aria-label="Tickets abertos">
                {tickets.open.map(({ channelId, userId, roleId, createdAt }) => {
                  const channel = formatChannelLabel(channelId);
                  return (
                    <li className="dash-queue-item" key={channelId}>
                      <div className="dash-stack dash-gap-05">
                        <strong className="dash-field-label">{channel}</strong>
                        <span className="dash-hint">Autor: {userId}</span>
                        <span className="dash-hint">Suporte: {formatRoleLabel(roleId)}</span>
                        <span className="dash-hint">Aberto em {date.format(createdAt)}</span>
                      </div>
                      <AceButton variant="outline" disabled={busy} aria-label={`Fechar ticket ${channel}`} onClick={() => {
                        if (window.confirm(`Fechar o ticket de ${userId}? O canal ${channel} e todas as mensagens serão excluídos permanentemente.`)) {
                          void request({ channelId, confirm: true });
                        }
                      }}>Fechar</AceButton>
                    </li>
                  );
                })}
              </ul>
            )}
          </AceCardContent>
        </AceCard>
      </>}
    </div>
  );
}
