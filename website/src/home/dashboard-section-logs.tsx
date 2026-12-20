import { useMemo, type Dispatch, type SetStateAction } from "react";
import { Send } from "@/brand/ace-icons";
import {
  AceAccordion, AceAccordionContent, AceAccordionItem, AceAccordionTrigger,
  AceBadge, AceButton, AceCard, AceCardContent, AceCardDescription, AceCardFooter,
  AceCardHeader, AceCardTitle, AceChip, AceFieldGroup, AceFieldLabel, AceIcon, AceInput,
  AceSeparator, AceSwitch,
} from "@/brand/ace-ui";
import {
  ID_RE, LOG_CATEGORIES,
  type GuildSettings, type LogCategory,
} from "@/home/dashboard-model";
import { ResourceChoices } from "@/home/resource-choices";
import type { ChannelChoiceMap, LogsTestFeedback } from "@/home/dashboard-hooks";

export function DashboardSectionLogs({ draft, setDraft, isLive, channelMap, formatChannelLabel, resolvedDraftLogChannel, testingLogs, logsTestFeedback, onSendTest, clearTestFeedback, customIgnoredChannel, setCustomIgnoredChannel, inputHint, setInputHint }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
  readonly isLive: boolean;
  readonly channelMap: ChannelChoiceMap;
  readonly formatChannelLabel: (id: string) => string;
  readonly resolvedDraftLogChannel: string | undefined;
  readonly testingLogs: boolean;
  readonly logsTestFeedback: LogsTestFeedback | null;
  readonly onSendTest: () => void;
  readonly clearTestFeedback: () => void;
  readonly customIgnoredChannel: string;
  readonly setCustomIgnoredChannel: (value: string) => void;
  readonly inputHint: string | null;
  readonly setInputHint: (value: string | null) => void;
}) {
  const logsChannelIds = useMemo(
    () => [
      ...new Set([
        ...channelMap.keys(),
        ...(draft.logs.channelId ? [draft.logs.channelId] : []),
      ]),
    ],
    [channelMap, draft.logs.channelId],
  );

  const logsIgnoredIds = useMemo(
    () => [
      ...new Set([
        ...channelMap.keys(),
        ...draft.logs.ignoredChannels,
      ]),
    ],
    [channelMap, draft.logs.ignoredChannels],
  );

  const dedicatedOverridesCount = useMemo(
    () => Object.values(draft.logs.channels).filter(Boolean).length,
    [draft.logs.channels],
  );

  const selectLogsDefaultChannel = (channelId: string) => {
    clearTestFeedback();
    setDraft((prev) => {
      const nextChannel = prev.logs.channelId === channelId ? "" : channelId;
      const shouldAutoEnable =
        Boolean(nextChannel) &&
        !prev.logs.enabled &&
        !prev.logs.channelId &&
        Object.keys(prev.logs.channels).length === 0;
      return {
        ...prev,
        logs: {
          ...prev.logs,
          enabled: shouldAutoEnable ? true : prev.logs.enabled,
          channelId: nextChannel,
        },
      };
    });
  };

  const toggleLogCategory = (cat: LogCategory) => {
    setDraft((prev) => {
      const isDisabled = prev.logs.disabled.includes(cat);
      return {
        ...prev,
        logs: {
          ...prev.logs,
          disabled: isDisabled
            ? prev.logs.disabled.filter((item) => item !== cat)
            : [...prev.logs.disabled, cat],
        },
      };
    });
  };

  const setLogCategoryChannel = (cat: LogCategory, channelId: string) => {
    clearTestFeedback();
    setDraft((prev) => {
      const nextChannels: Partial<Record<LogCategory, string>> = { ...prev.logs.channels };
      if (!channelId || nextChannels[cat] === channelId) {
        delete nextChannels[cat];
      } else {
        nextChannels[cat] = channelId;
      }
      const shouldAutoEnable =
        Boolean(nextChannels[cat]) &&
        !prev.logs.enabled &&
        !prev.logs.channelId &&
        Object.keys(prev.logs.channels).length === 0;
      return {
        ...prev,
        logs: {
          ...prev.logs,
          enabled: shouldAutoEnable ? true : prev.logs.enabled,
          channels: nextChannels,
        },
      };
    });
  };

  const toggleIgnoredLogChannel = (channelId: string) => {
    setDraft((prev) => {
      const exists = prev.logs.ignoredChannels.includes(channelId);
      return {
        ...prev,
        logs: {
          ...prev.logs,
          ignoredChannels: exists
            ? prev.logs.ignoredChannels.filter((c) => c !== channelId)
            : [...prev.logs.ignoredChannels, channelId].slice(0, 30),
        },
      };
    });
  };

  const addCustomIgnoredChannel = () => {
    const clean = customIgnoredChannel.trim();
    if (!clean) return;
    if (isLive && !ID_RE.test(clean)) {
      setInputHint("Informe o ID numérico do canal a ignorar.");
      return;
    }
    setInputHint(null);
    const formatted = clean.startsWith("#") || ID_RE.test(clean) ? clean : `#${clean}`;
    if (draft.logs.ignoredChannels.length >= 30) return setInputHint("Selecione até 30 canais.");
    if (!draft.logs.ignoredChannels.includes(formatted)) {
      toggleIgnoredLogChannel(formatted);
    }
    setCustomIgnoredChannel("");
  };

  return (
    <div className="dash-stack dash-gap-5">
      <AceCard variant="outline" className="ace-card-pad-lg">
        <AceCardHeader>
          <div className="dash-head-row">
            <div>
              <AceCardTitle>Logs do servidor</AceCardTitle>
              <AceCardDescription>
                Registra eventos nos canais escolhidos. Mensagens dos
                próprios canais de log são ignoradas automaticamente.
              </AceCardDescription>
            </div>
            <AceSwitch
              aria-label="Estado dos logs do servidor"
              checked={draft.logs.enabled}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  logs: { ...prev.logs, enabled: checked },
                }))
              }
            />
          </div>
        </AceCardHeader>

        <AceSeparator decorative />

        <AceCardContent className="dash-stack dash-gap-6">
          <div className="dash-stack dash-gap-3">
            <div className="dash-stack dash-gap-05">
              <span className="dash-field-label">
                Canal padrão de logs
              </span>
              <span className="dash-hint">
                {draft.logs.channelId.trim()
                  ? `Selecionado: ${formatChannelLabel(draft.logs.channelId.trim())}`
                  : "Usado por todas as categorias ativas sem canal dedicado."}
              </span>
            </div>

            {logsChannelIds.length > 0 && (
              <ResourceChoices
                ids={logsChannelIds}
                selected={[draft.logs.channelId.trim()]}
                label="Canal padrão de logs"
                channels={channelMap}
                toggle={selectLogsDefaultChannel}
              />
            )}

            <div className="dash-max-xs">
              <AceFieldGroup name="logs-default-channel">
                <AceFieldLabel>ID manual do canal (opcional)</AceFieldLabel>
                <AceInput
                  value={draft.logs.channelId}
                  onValueChange={(value) => {
                    clearTestFeedback();
                    setDraft((prev) => ({
                      ...prev,
                      logs: { ...prev.logs, channelId: value },
                    }));
                  }}
                  placeholder="ID numérico do canal"
                />
              </AceFieldGroup>
            </div>
          </div>

          <div className="dash-stack dash-gap-25">
            <div className="dash-stack dash-gap-05">
              <span className="dash-field-label">
                Categorias monitoradas
              </span>
              <span className="dash-hint">
                Escolha quais eventos o Ace registra no servidor.
              </span>
            </div>
            <div
              role="group"
              aria-label="Categorias de logs"
              className="dash-wrap"
            >
              {LOG_CATEGORIES.map((cat) => (
                <AceChip
                  key={cat.id}
                  pressed={!draft.logs.disabled.includes(cat.id)}
                  onPressedChange={() => toggleLogCategory(cat.id)}
                >
                  {cat.label}
                </AceChip>
              ))}
            </div>
          </div>

          <div className="dash-accordion-panel">
            <AceAccordion>
              <AceAccordionItem value="dedicated-channels">
                <AceAccordionTrigger className="ace-accordion-trigger-compact">
                  <span className="dash-inline">
                    <span>Canais dedicados por categoria</span>
                    {dedicatedOverridesCount > 0 && (
                      <AceBadge variant="accent">
                        {dedicatedOverridesCount} dedicado
                        {dedicatedOverridesCount === 1 ? "" : "s"}
                      </AceBadge>
                    )}
                  </span>
                </AceAccordionTrigger>
                <AceAccordionContent>
                  <div className="dash-accordion-list">
                    {LOG_CATEGORIES.map((cat) => {
                      const currentOverride = draft.logs.channels[cat.id] ?? "";
                      const categoryChannels = [
                        ...new Set([
                          ...channelMap.keys(),
                          ...(currentOverride ? [currentOverride] : []),
                        ]),
                      ];
                      return (
                        <div
                          key={cat.id}
                          className="dash-log-category"
                        >
                          <div className="dash-head-row dash-head-tight">
                            <div className="dash-stack">
                              <span className="dash-field-label">
                                {cat.label}
                              </span>
                              <span className="dash-caption">
                                {cat.description}
                              </span>
                            </div>
                            <AceBadge variant={currentOverride ? "accent" : "neutral"}>
                              {currentOverride
                                ? formatChannelLabel(currentOverride)
                                : "Canal padrão"}
                            </AceBadge>
                          </div>

                          {channelMap.size > 0 ? (
                            <ResourceChoices
                              ids={categoryChannels}
                              selected={[currentOverride]}
                              label={`Canais para ${cat.label}`}
                              channels={channelMap}
                              toggle={(id) => setLogCategoryChannel(cat.id, id)}
                              clearLabel="Usar padrão"
                              placeholder="Selecionar canal"
                            />
                          ) : (
                            <div className="dash-max-xs">
                              <AceInput
                                aria-label={`Canal dedicado para ${cat.label}`}
                                value={currentOverride}
                                onValueChange={(val) =>
                                  setLogCategoryChannel(cat.id, val.trim())
                                }
                                placeholder="ID numérico do canal"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </AceAccordionContent>
              </AceAccordionItem>
            </AceAccordion>
          </div>

          <div className="dash-stack dash-gap-3">
            <div className="dash-stack dash-gap-05">
              <span className="dash-field-label">
                Canais ignorados (mensagens)
              </span>
              <span className="dash-hint">
                Edições e exclusões nestes canais não serão registradas
                (máximo de 30).
              </span>
            </div>

            {logsIgnoredIds.length > 0 && (
              <ResourceChoices
                ids={logsIgnoredIds}
                selected={draft.logs.ignoredChannels}
                label="Canais ignorados"
                channels={channelMap}
                toggle={toggleIgnoredLogChannel}
                limit={30}
              />
            )}

            <div className="dash-input-row">
              <AceInput
                aria-label="Adicionar canal ignorado por ID numérico"
                value={customIgnoredChannel}
                onValueChange={(val) => {
                  setCustomIgnoredChannel(val);
                  if (inputHint) setInputHint(null);
                }}
                placeholder="Ignorar por ID do canal"
              />
              <AceButton
                variant="outline"
                size="sm"
                onClick={addCustomIgnoredChannel}
              >
                Adicionar
              </AceButton>
            </div>
            {inputHint && (
              <p role="alert" className="dash-hint dash-hint-error">
                {inputHint}
              </p>
            )}
          </div>

          <div className="dash-setting-row">
            <div className="dash-stack dash-gap-05">
              <span className="dash-field-label">
                Ignorar mensagens de bots
              </span>
              <span className="dash-hint">
                Evita ruído de mensagens editadas ou apagadas por outros bots.
              </span>
            </div>
            <AceSwitch
              aria-label="Ignorar mensagens de bots nos logs"
              checked={draft.logs.ignoreBots}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  logs: { ...prev.logs, ignoreBots: checked },
                }))
              }
            />
          </div>
        </AceCardContent>

        <AceSeparator decorative />

        <AceCardFooter className="dash-card-footer-stack">
          <div className="dash-head-row">
            <div className="dash-stack dash-gap-05">
              <span className="dash-field-label">
                Testar envio de logs
              </span>
              <span className="dash-hint">
                {resolvedDraftLogChannel
                  ? `Envia um embed de teste em ${formatChannelLabel(resolvedDraftLogChannel)}.`
                  : "Selecione um canal padrão ou dedicado para habilitar o teste."}
              </span>
            </div>
            <AceButton
              variant="outline"
              size="sm"
              pending={testingLogs}
              disabled={!resolvedDraftLogChannel || (isLive && !ID_RE.test(resolvedDraftLogChannel))}
              icon={<AceIcon icon={Send} size={16} />}
              onClick={onSendTest}
            >
              Enviar teste
            </AceButton>
          </div>

          {logsTestFeedback && (
            <div
              role={logsTestFeedback.tone === "error" ? "alert" : "status"}
              className={
                logsTestFeedback.tone === "error"
                  ? "dash-feedback dash-feedback-error"
                  : "dash-feedback dash-feedback-success"
              }
            >
              {logsTestFeedback.text}
            </div>
          )}
        </AceCardFooter>
      </AceCard>
    </div>
  );
}
