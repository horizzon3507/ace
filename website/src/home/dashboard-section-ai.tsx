import { useMemo, type Dispatch, type SetStateAction } from "react";
import { Delete } from "@/brand/ace-icons";
import {
  AceBadge, AceButton, AceCard, AceCardContent, AceCardDescription, AceCardFooter,
  AceCardHeader, AceCardTitle, AceChip, AceFieldDescription, AceFieldGroup, AceFieldLabel,
  AceIcon, AceInput, AceSegmented, AceSegmentedItem, AceSeparator, AceSwitch,
} from "@/brand/ace-ui";
import {
  ID_RE, isVoiceChannelType,
  type AiRuntimeInfo, type GuildAiStyle, type GuildSettings,
} from "@/home/dashboard-model";
import { ResourceChoices } from "@/home/resource-choices";
import type { ChannelChoiceMap } from "@/home/dashboard-hooks";

export function DashboardSectionAi({ draft, setDraft, isLive, busy, channelMap, activeAiRuntime, activeMemos, clearingMemos, onClearMemos, customChannel, setCustomChannel, inputHint, setInputHint }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
  readonly isLive: boolean;
  readonly busy: boolean;
  readonly channelMap: ChannelChoiceMap;
  readonly activeAiRuntime: AiRuntimeInfo | null;
  readonly activeMemos: readonly string[];
  readonly clearingMemos: boolean;
  readonly onClearMemos: () => void;
  readonly customChannel: string;
  readonly setCustomChannel: (value: string) => void;
  readonly inputHint: string | null;
  readonly setInputHint: (value: string | null) => void;
}) {
  const aiChannelIds = useMemo(
    () => [
      ...new Set([
        ...[...channelMap.entries()]
          .filter(([, channel]) => !isVoiceChannelType(channel.type))
          .map(([id]) => id),
        ...draft.ai.channels,
      ]),
    ],
    [channelMap, draft.ai.channels],
  );

  const toggleAiChannel = (channelId: string) => {
    setDraft((prev) => {
      const exists = prev.ai.channels.includes(channelId);
      return {
        ...prev,
        ai: {
          ...prev.ai,
          channels: exists
            ? prev.ai.channels.filter((c) => c !== channelId)
            : [...prev.ai.channels, channelId].slice(0, 20),
        },
      };
    });
  };

  const addCustomChannel = () => {
    const clean = customChannel.trim();
    if (!clean) return;
    if (isLive && !ID_RE.test(clean)) {
      setInputHint("Informe o ID numérico do canal.");
      return;
    }
    setInputHint(null);
    const formatted = clean.startsWith("#") || ID_RE.test(clean) ? clean : `#${clean}`;
    if (draft.ai.channels.length >= 20) return setInputHint("Selecione até 20 canais.");
    if (!draft.ai.channels.includes(formatted)) {
      toggleAiChannel(formatted);
    }
    setCustomChannel("");
  };

  return (
    <div className="dash-stack dash-gap-5">
      <AceCard variant="outline" className="ace-card-pad-lg">
        <AceCardHeader>
          <div className="dash-head-row">
            <div>
              <AceCardTitle>Agente no servidor</AceCardTitle>
              <AceCardDescription>
                Controla se o Ace responde quando mencionado com @Ace.
              </AceCardDescription>
            </div>
            <AceSwitch
              aria-label="Estado do agente no servidor"
              checked={draft.ai.enabled}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  ai: { ...prev.ai, enabled: checked },
                }))
              }
            />
          </div>
        </AceCardHeader>

        <AceSeparator decorative />

        <AceCardContent className="dash-stack dash-gap-6">
          <div className="dash-stack dash-gap-2">
            <span className="dash-field-label">
              Estilo de resposta
            </span>
            <AceSegmented
              aria-label="Estilo de resposta do agente"
              value={draft.ai.style}
              onValueChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  ai: { ...prev.ai, style: value as GuildAiStyle },
                }))
              }
              fill
            >
              <AceSegmentedItem value="padrao">Padrão</AceSegmentedItem>
              <AceSegmentedItem value="curto">Curto</AceSegmentedItem>
              <AceSegmentedItem value="tecnico">Técnico</AceSegmentedItem>
            </AceSegmented>
          </div>

          <div className="dash-max-xs">
            <AceFieldGroup name="ai-cooldown">
              <AceFieldLabel>Intervalo por usuário (segundos)</AceFieldLabel>
              <AceInput
                type="number"
                min={1}
                max={120}
                value={draft.ai.cooldownSec ? String(draft.ai.cooldownSec) : ""}
                onValueChange={(raw) => {
                  const parsed = Number(raw);
                  setDraft((prev) => ({
                    ...prev,
                    ai: { ...prev.ai, cooldownSec: Number.isInteger(parsed) ? parsed : 0 },
                  }));
                }}
              />
              <AceFieldDescription>
                Entre 1 e 120 segundos entre mensagens da mesma pessoa.
              </AceFieldDescription>
            </AceFieldGroup>
          </div>

          <div className="dash-stack dash-gap-25">
            <span className="dash-field-label">
              Recursos ativos
            </span>
            <div
              role="group"
              aria-label="Recursos do agente"
              className="dash-wrap"
            >
              <AceChip
                pressed={draft.ai.canvas}
                onPressedChange={(pressed) =>
                  setDraft((prev) => ({
                    ...prev,
                    ai: { ...prev.ai, canvas: pressed },
                  }))
                }
              >
                Gráficos e imagens
              </AceChip>
              <AceChip
                pressed={draft.ai.web}
                onPressedChange={(pressed) =>
                  setDraft((prev) => ({
                    ...prev,
                    ai: { ...prev.ai, web: pressed },
                  }))
                }
              >
                Pesquisa na web
              </AceChip>
              <AceChip
                pressed={draft.ai.memory}
                onPressedChange={(pressed) =>
                  setDraft((prev) => ({
                    ...prev,
                    ai: { ...prev.ai, memory: pressed },
                  }))
                }
              >
                Memória do servidor
              </AceChip>
            </div>
          </div>

          <div className="dash-stack dash-gap-3">
            <div className="dash-stack dash-gap-05">
              <span className="dash-field-label">
                Canais permitidos
              </span>
              <span className="dash-hint">
                Sem seleção, o Ace responde em todos os canais. Selecione até 20.
              </span>
            </div>

            {aiChannelIds.length > 0 ? (
              <ResourceChoices
                ids={aiChannelIds}
                selected={draft.ai.channels}
                label="Canais permitidos"
                channels={channelMap}
                toggle={toggleAiChannel}
                limit={20}
              />
            ) : (
              <p className="dash-caption">
                Nenhum canal listado. Informe um ID numérico abaixo se quiser restringir.
              </p>
            )}

            <div className="dash-input-row">
              <AceInput
                aria-label="Adicionar canal por ID numérico"
                value={customChannel}
                onValueChange={(val) => {
                  setCustomChannel(val);
                  if (inputHint) setInputHint(null);
                }}
                placeholder="Adicionar por ID do canal"
              />
              <AceButton
                variant="outline"
                size="sm"
                onClick={addCustomChannel}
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
        </AceCardContent>

        {activeAiRuntime && (
          <>
            <AceSeparator decorative />
            <AceCardFooter className="dash-runtime-meta">
              <div className="dash-inline-wrap">
                <AceBadge variant={activeAiRuntime.enabled ? "success" : "neutral"}>
                  {activeAiRuntime.enabled ? "IA online" : "IA desativada"}
                </AceBadge>
                {activeAiRuntime.enabled && (
                  <span className="dash-mono">
                    {activeAiRuntime.accountsCount} conta
                    {activeAiRuntime.accountsCount === 1 ? "" : "s"}
                    {activeAiRuntime.providers
                      ? ` · ${activeAiRuntime.providers}`
                      : ""}
                  </span>
                )}
              </div>
              <span className="dash-mono">
                rápido: {activeAiRuntime.models.fast} · profundo:{" "}
                {activeAiRuntime.models.deep}
              </span>
            </AceCardFooter>
          </>
        )}
      </AceCard>

      <AceCard variant="outline" className="ace-card-pad-lg">
        <AceCardHeader>
          <div className="dash-head-row">
            <div className="dash-stack dash-gap-1">
              <div className="dash-inline">
                <AceCardTitle>Memórias do servidor</AceCardTitle>
                <AceBadge variant="neutral">{activeMemos.length}</AceBadge>
              </div>
              <AceCardDescription>
                Fatos salvos pelo Ace para manter contexto nas conversas deste servidor.
              </AceCardDescription>
            </div>
            <AceButton
              variant="outline"
              size="sm"
              pending={clearingMemos}
              disabled={activeMemos.length === 0 || busy}
              icon={<AceIcon icon={Delete} size={16} />}
              onClick={onClearMemos}
            >
              Limpar memórias
            </AceButton>
          </div>
        </AceCardHeader>

        <AceCardContent>
          {activeMemos.length === 0 ? (
            <p className="dash-empty-text">
              Nenhuma memória registrada para este servidor ainda.
            </p>
          ) : (
            <ul
              role="list"
              className="dash-panel-list dash-panel-list-surface"
            >
              {activeMemos.map((memo, index) => (
                <li
                  key={`${index}-${memo.slice(0, 24)}`}
                  className="dash-panel-item"
                >
                  {memo}
                </li>
              ))}
            </ul>
          )}
        </AceCardContent>
      </AceCard>
    </div>
  );
}
