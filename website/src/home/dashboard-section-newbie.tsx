import { useMemo, type Dispatch, type RefObject, type SetStateAction } from "react";
import {
  AceBadge, AceCard, AceCardContent, AceCardDescription, AceCardHeader, AceCardTitle,
  AceChip, AceFieldDescription, AceFieldGroup, AceFieldLabel, AceInput, AceSegmented,
  AceSegmentedItem, AceSeparator, AceSwitch,
} from "@/brand/ace-ui";
import {
  DURATION_PRESETS, formatRemainingMs,
  type GuildSettings, type NewbieTarget, type PendingNewbiesInfo,
} from "@/home/dashboard-model";
import { ResourceChoices } from "@/home/resource-choices";
import type { RoleChoiceMap } from "@/home/dashboard-hooks";

export function DashboardSectionNewbie({ draft, setDraft, roleMap, formatRoleLabel, activePendingNewbies, now, queueRef }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
  readonly roleMap: RoleChoiceMap;
  readonly formatRoleLabel: (id: string) => string;
  readonly activePendingNewbies: PendingNewbiesInfo;
  readonly now: number;
  readonly queueRef: RefObject<HTMLDivElement | null>;
}) {
  const newbieRoleIds = useMemo(
    () => [
      ...new Set([
        ...roleMap.keys(),
        ...(draft.newbie.role.trim() ? [draft.newbie.role.trim()] : []),
      ]),
    ],
    [roleMap, draft.newbie.role],
  );

  return (
    <div className="dash-stack dash-gap-5">
      <AceCard variant="outline" className="ace-card-pad-lg">
        <AceCardHeader>
          <div className="dash-head-row">
            <div>
              <AceCardTitle>Cargo temporário de novato</AceCardTitle>
              <AceCardDescription>
                Entrega um cargo ao entrar e remove automaticamente
                depois do tempo definido (1m até 30d).
              </AceCardDescription>
            </div>
            <AceSwitch
              aria-label="Estado do cargo de novato"
              checked={draft.newbie.enabled}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  newbie: { ...prev.newbie, enabled: checked },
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
                Cargo de novato
              </span>
              <span className="dash-hint">
                {draft.newbie.role.trim()
                  ? `Selecionado: ${formatRoleLabel(draft.newbie.role.trim())}`
                  : "Escolha um cargo abaixo ou informe o ID numérico."}
              </span>
            </div>

            {newbieRoleIds.length > 0 && (
              <ResourceChoices
                ids={newbieRoleIds}
                selected={[draft.newbie.role.trim()]}
                label="Cargos de novato"
                roles={roleMap}
                toggle={(id) => setDraft({ ...draft, newbie: { ...draft.newbie, role: draft.newbie.role.trim() === id ? "" : id } })}
              />
            )}

            <div className="dash-max-xs">
              <AceFieldGroup name="newbie-role">
                <AceFieldLabel>ID manual do cargo (opcional)</AceFieldLabel>
                <AceInput
                  value={draft.newbie.role}
                  onValueChange={(value) =>
                    setDraft((prev) => ({
                      ...prev,
                      newbie: { ...prev.newbie, role: value },
                    }))
                  }
                  placeholder="ID numérico do cargo"
                />
              </AceFieldGroup>
            </div>
          </div>

          <div className="dash-stack dash-gap-25">
            <AceFieldGroup name="newbie-duration">
              <AceFieldLabel>Duração até remover o cargo</AceFieldLabel>
              <AceInput
                value={draft.newbie.duration}
                onValueChange={(value) =>
                  setDraft((prev) => ({
                    ...prev,
                    newbie: { ...prev.newbie, duration: value },
                  }))
                }
                placeholder="Ex.: 24h, 3d, 7d"
              />
              <AceFieldDescription>
                Mínimo de 1 minuto (1m) e máximo de 30 dias (30d).
              </AceFieldDescription>
            </AceFieldGroup>
            <div className="dash-wrap">
              {DURATION_PRESETS.map((preset) => (
                <AceChip
                  key={preset}
                  pressed={draft.newbie.duration === preset}
                  onPressedChange={() =>
                    setDraft((prev) => ({
                      ...prev,
                      newbie: { ...prev.newbie, duration: preset },
                    }))
                  }
                >
                  {preset}
                </AceChip>
              ))}
            </div>
          </div>

          <div className="dash-stack dash-gap-2">
            <span className="dash-field-label">
              Quem recebe o cargo
            </span>
            <AceSegmented
              aria-label="Público alvo do cargo de novato"
              value={draft.newbie.target}
              onValueChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  newbie: {
                    ...prev.newbie,
                    target: value as NewbieTarget,
                  },
                }))
              }
              fill
            >
              <AceSegmentedItem value="user">Pessoas</AceSegmentedItem>
              <AceSegmentedItem value="all">Todos</AceSegmentedItem>
              <AceSegmentedItem value="app">Bots</AceSegmentedItem>
            </AceSegmented>
          </div>
        </AceCardContent>
      </AceCard>

      <AceCard variant="surface" className="ace-card-pad-md">
        <div ref={queueRef} tabIndex={-1} className="dash-stack dash-gap-3">
          <div className="dash-head-row dash-head-tight">
            <div className="dash-stack dash-gap-05">
              <span className="dash-field-label">
                Fila de remoção automática
              </span>
              <span className="dash-hint">
                {activePendingNewbies.count === 0
                  ? "Nenhum membro aguardando remoção do cargo de novato no momento."
                  : `Exibindo ${activePendingNewbies.entries.length} de ${activePendingNewbies.count}.`}
              </span>
            </div>
            <AceBadge variant={activePendingNewbies.count > 0 ? "accent" : "neutral"}>
              {activePendingNewbies.count} pendente
              {activePendingNewbies.count === 1 ? "" : "s"}
            </AceBadge>
          </div>

          {activePendingNewbies.entries.length > 0 && (
            <ul
              role="list"
              className="dash-panel-list"
            >
              {activePendingNewbies.entries.map((entry) => (
                <li
                  key={`${entry.userId}:${entry.roleId}`}
                  className="dash-queue-item"
                >
                  <span className="dash-mono dash-text-fg">
                    ID {entry.userId} · {formatRoleLabel(entry.roleId)}
                  </span>
                  <span className="dash-text-muted">
                    {formatRemainingMs(entry.expiresAt, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AceCard>
    </div>
  );
}
