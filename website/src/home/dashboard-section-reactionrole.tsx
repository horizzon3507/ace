import { useMemo, type Dispatch, type SetStateAction } from "react";
import { Delete } from "@/brand/ace-icons";
import {
  AceButton, AceCard, AceCardContent, AceCardDescription, AceCardHeader, AceCardTitle,
  AceFieldDescription, AceFieldGroup, AceFieldLabel, AceIcon, AceInput,
} from "@/brand/ace-ui";
import {
  ID_RE, MAX_REACTION_ROLE_ENTRIES, MAX_REACTION_ROLE_MESSAGES,
  type GuildSettings,
} from "@/home/dashboard-model";
import { ResourceChoices } from "@/home/resource-choices";
import type { ChannelChoiceMap, RoleChoiceMap } from "@/home/dashboard-hooks";

export function DashboardSectionReactionrole({ draft, setDraft, busy, channelMap, roleMap, formatChannelLabel, formatRoleLabel, inputHint, setInputHint, newReactionMessage, setNewReactionMessage, newReactionChannel, setNewReactionChannel }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
  readonly busy: boolean;
  readonly channelMap: ChannelChoiceMap;
  readonly roleMap: RoleChoiceMap;
  readonly formatChannelLabel: (id: string) => string;
  readonly formatRoleLabel: (id: string) => string;
  readonly inputHint: string | null;
  readonly setInputHint: (value: string | null) => void;
  readonly newReactionMessage: string;
  readonly setNewReactionMessage: (value: string) => void;
  readonly newReactionChannel: string;
  readonly setNewReactionChannel: Dispatch<SetStateAction<string>>;
}) {
  const reactionMessages = useMemo(
    () => Object.entries(draft.reactionRoles.messages),
    [draft.reactionRoles],
  );
  const reactionChannelIds = useMemo(
    () => [
      ...new Set([
        ...channelMap.keys(),
        ...reactionMessages.map(([, panel]) => panel.channelId.trim()).filter(Boolean),
        ...(newReactionChannel ? [newReactionChannel] : []),
      ]),
    ],
    [channelMap, reactionMessages, newReactionChannel],
  );
  const reactionRoleIds = useMemo(
    () => [
      ...new Set([
        ...roleMap.keys(),
        ...reactionMessages.flatMap(([, panel]) =>
          panel.entries.map((entry) => entry.roleId.trim()).filter(Boolean),
        ),
      ]),
    ],
    [roleMap, reactionMessages],
  );

  const updateReactionPanel = (
    messageId: string,
    updater: (panel: GuildSettings["reactionRoles"]["messages"][string]) => GuildSettings["reactionRoles"]["messages"][string],
  ) => {
    setDraft((prev) => {
      const current = prev.reactionRoles.messages[messageId];
      if (!current) return prev;
      return {
        ...prev,
        reactionRoles: {
          messages: { ...prev.reactionRoles.messages, [messageId]: updater(current) },
        },
      };
    });
  };

  const addReactionPanel = () => {
    const messageId = newReactionMessage.trim();
    const channelId = newReactionChannel.trim();
    if (!ID_RE.test(messageId) || !ID_RE.test(channelId)) {
      setInputHint("Informe o ID numérico da mensagem e escolha o canal.");
      return;
    }
    if (draft.reactionRoles.messages[messageId]) {
      setInputHint("Já existe um painel configurado para essa mensagem.");
      return;
    }
    if (reactionMessages.length >= MAX_REACTION_ROLE_MESSAGES) {
      setInputHint(`Limite de ${MAX_REACTION_ROLE_MESSAGES} mensagens com cargos por reação atingido.`);
      return;
    }
    setInputHint(null);
    setDraft((prev) => ({
      ...prev,
      reactionRoles: {
        messages: {
          ...prev.reactionRoles.messages,
          [messageId]: { channelId, entries: [{ emoji: "", roleId: "" }] },
        },
      },
    }));
    setNewReactionMessage("");
    setNewReactionChannel("");
  };

  const removeReactionPanel = (messageId: string) => {
    setDraft((prev) => {
      const next = { ...prev.reactionRoles.messages };
      delete next[messageId];
      return { ...prev, reactionRoles: { messages: next } };
    });
  };

  const addReactionEntry = (messageId: string) => {
    const panel = draft.reactionRoles.messages[messageId];
    if (!panel) return;
    if (panel.entries.length >= MAX_REACTION_ROLE_ENTRIES) {
      setInputHint(`Limite de ${MAX_REACTION_ROLE_ENTRIES} ligações por mensagem atingido.`);
      return;
    }
    setInputHint(null);
    updateReactionPanel(messageId, (current) => ({
      ...current,
      entries: [...current.entries, { emoji: "", roleId: "" }],
    }));
  };

  const updateReactionEntry = (
    messageId: string,
    index: number,
    patch: { readonly emoji?: string; readonly roleId?: string },
  ) => {
    updateReactionPanel(messageId, (current) => ({
      ...current,
      entries: current.entries.map((entry, idx) => (idx === index ? { ...entry, ...patch } : entry)),
    }));
  };

  const removeReactionEntry = (messageId: string, index: number) => {
    updateReactionPanel(messageId, (current) => ({
      ...current,
      entries: current.entries.filter((_, idx) => idx !== index),
    }));
  };

  return (
    <div className="dash-stack dash-gap-4">
      {reactionMessages.length === 0 ? (
        <AceCard variant="surface" className="ace-card-pad-lg">
          <div className="dash-stack dash-gap-1">
            <AceCardTitle>Nenhum cargo por reação configurado ainda</AceCardTitle>
            <AceCardDescription>
              Ligue emojis de uma mensagem a cargos: quem reagir recebe o cargo e, ao tirar a reação, perde o cargo.
            </AceCardDescription>
          </div>
        </AceCard>
      ) : (
        reactionMessages.map(([messageId, panel]) => (
          <AceCard key={messageId} variant="outline" className="ace-card-pad-lg">
            <AceCardHeader>
              <div className="dash-head-row">
                <div className="dash-stack dash-gap-05">
                  <AceCardTitle>Mensagem <code>{messageId}</code></AceCardTitle>
                  <AceCardDescription>
                    {panel.channelId.trim()
                      ? formatChannelLabel(panel.channelId.trim())
                      : "Informe o canal onde a mensagem está."}
                  </AceCardDescription>
                </div>
                <AceButton
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => removeReactionPanel(messageId)}
                >
                  Remover painel
                </AceButton>
              </div>
            </AceCardHeader>
            <AceCardContent className="dash-stack dash-gap-4">
              <AceFieldGroup name={`reaction-channel-${messageId}`}>
                <AceFieldLabel>Canal da mensagem</AceFieldLabel>
                <ResourceChoices
                  ids={reactionChannelIds}
                  selected={panel.channelId.trim() ? [panel.channelId.trim()] : []}
                  label="Canal da mensagem"
                  channels={channelMap}
                  toggle={(id) =>
                    updateReactionPanel(messageId, (current) => ({
                      ...current,
                      channelId: current.channelId.trim() === id ? "" : id,
                    }))
                  }
                  clearLabel="Limpar canal"
                  placeholder="Selecionar canal"
                />
                <AceFieldDescription>
                  {panel.channelId.trim()
                    ? `Canal: #${channelMap.get(panel.channelId.trim())?.name ?? panel.channelId.trim()}`
                    : "Escolha o canal onde a mensagem está."}
                </AceFieldDescription>
              </AceFieldGroup>

              <div className="dash-stack dash-gap-3">
                <div className="dash-head-row dash-head-tight">
                  <span className="dash-field-label">Ligações</span>
                  <AceButton
                    variant="outline"
                    size="sm"
                    disabled={busy || panel.entries.length >= MAX_REACTION_ROLE_ENTRIES}
                    onClick={() => addReactionEntry(messageId)}
                  >
                    Adicionar ligação
                  </AceButton>
                </div>
                {panel.entries.length === 0 ? (
                  <p className="dash-caption">Adicione uma ligação de emoji e cargo para ativar esta mensagem.</p>
                ) : (
                  panel.entries.map((entry, index) => (
                    <div key={`${messageId}-${index}`} className="dash-stack dash-gap-2">
                      <div className="dash-role-add-row">
                        <div className="dash-role-field">
                          <AceFieldGroup name={`reaction-emoji-${messageId}-${index}`}>
                            <AceFieldLabel>Emoji</AceFieldLabel>
                            <AceInput
                              value={entry.emoji}
                              onValueChange={(value) => updateReactionEntry(messageId, index, { emoji: value })}
                              placeholder="Ex.: 🔥 ou <:vip:123>"
                            />
                          </AceFieldGroup>
                        </div>
                        <div className="dash-role-field">
                          <AceFieldGroup name={`reaction-role-${messageId}-${index}`}>
                            <AceFieldLabel>Cargo</AceFieldLabel>
                            {reactionRoleIds.length > 0 ? (
                              <ResourceChoices
                                ids={reactionRoleIds}
                                selected={entry.roleId.trim() ? [entry.roleId.trim()] : []}
                                label={`Cargo da ligação ${index + 1}`}
                                roles={roleMap}
                                toggle={(id) =>
                                  updateReactionEntry(messageId, index, {
                                    roleId: entry.roleId.trim() === id ? "" : id,
                                  })
                                }
                                clearLabel="Limpar cargo"
                                placeholder="Selecionar cargo"
                              />
                            ) : (
                              <p className="dash-caption">
                                Nenhum cargo listado. Informe o ID manual abaixo.
                              </p>
                            )}
                          </AceFieldGroup>
                        </div>
                        <AceButton
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => removeReactionEntry(messageId, index)}
                          icon={<AceIcon icon={Delete} size={16} />}
                        >
                          Remover
                        </AceButton>
                      </div>
                      <div className="dash-max-xs">
                        <AceFieldGroup name={`reaction-role-manual-${messageId}-${index}`}>
                          <AceFieldLabel>ID manual do cargo (opcional)</AceFieldLabel>
                          <AceInput
                            value={entry.roleId}
                            onValueChange={(value) => updateReactionEntry(messageId, index, { roleId: value })}
                            placeholder="Ex.: 123456789012345678"
                          />
                        </AceFieldGroup>
                      </div>
                      <span className="dash-hint">
                        {entry.roleId.trim()
                          ? `Cargo: ${formatRoleLabel(entry.roleId.trim())}`
                          : "Escolha um cargo ou informe o ID numérico."}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </AceCardContent>
          </AceCard>
        ))
      )}

      <AceCard variant="surface" className="ace-card-pad-md">
        <div className="dash-stack dash-gap-3">
          <div className="dash-stack dash-gap-05">
            <AceCardTitle>Adicionar painel</AceCardTitle>
            <AceCardDescription>
              Use o ID da mensagem onde o Ace vai reagir e ligar as reações aos cargos.
            </AceCardDescription>
          </div>
          <div className="dash-role-add-row">
            <div className="dash-role-field">
              <AceFieldGroup name="reaction-new-message">
                <AceFieldLabel>ID da mensagem</AceFieldLabel>
                <AceInput
                  value={newReactionMessage}
                  onValueChange={(value) => {
                    setNewReactionMessage(value);
                    if (inputHint) setInputHint(null);
                  }}
                  placeholder="ID numérico da mensagem"
                />
              </AceFieldGroup>
            </div>
            <div className="dash-role-field">
              <AceFieldGroup name="reaction-new-channel">
                <AceFieldLabel>Canal da mensagem</AceFieldLabel>
                <ResourceChoices
                  ids={reactionChannelIds}
                  selected={newReactionChannel ? [newReactionChannel] : []}
                  label="Canal da mensagem"
                  channels={channelMap}
                  toggle={(id) => {
                    setNewReactionChannel((prev) => (prev === id ? "" : id));
                    if (inputHint) setInputHint(null);
                  }}
                  clearLabel="Limpar canal"
                  placeholder="Selecionar canal"
                />
              </AceFieldGroup>
            </div>
            <AceButton
              variant="outline"
              size="sm"
              disabled={busy || reactionMessages.length >= MAX_REACTION_ROLE_MESSAGES}
              onClick={addReactionPanel}
            >
              Adicionar painel
            </AceButton>
          </div>
          {inputHint && (
            <p role="alert" className="dash-hint dash-hint-error">{inputHint}</p>
          )}
        </div>
      </AceCard>
    </div>
  );
}
