import type { Dispatch, SetStateAction } from "react";
import {
  AceButton, AceCard, AceCardContent, AceCardDescription, AceCardHeader, AceCardTitle,
  AceFieldGroup, AceNumberInput, AceSegmented, AceSegmentedItem,
} from "@/brand/ace-ui";
import { MAX_ACTIVITY_RULES, type ActivityRule } from "../../../src/activity-rules";
import type { GuildSettings } from "./dashboard-model";
import type { RoleChoiceMap } from "./dashboard-hooks";
import { ResourceChoices } from "./resource-choices";

export function DashboardSectionActivity({ draft, setDraft, roleMap, busy }: {
  draft: GuildSettings;
  setDraft: Dispatch<SetStateAction<GuildSettings>>;
  roleMap: RoleChoiceMap;
  busy: boolean;
}) {
  const rules = draft.activityRoles;
  const change = (activityRoles: ActivityRule[]) => setDraft({ ...draft, activityRoles });
  const ids = [...roleMap.keys()];
  return (
    <div className="dash-stack dash-gap-5">
      <AceCard variant="outline" className="ace-card-pad-lg">
        <AceCardHeader>
          <AceCardTitle>Regras de atividade</AceCardTitle>
          <AceCardDescription>
            A contagem começa ao salvar a primeira regra. Bots, webhooks e tickets ficam de fora.
            Os cargos se acumulam e expiram à meia-noite de Brasília. Remova todas as regras para desativar.
          </AceCardDescription>
        </AceCardHeader>
        <AceCardContent>
          <AceButton variant="outline" size="sm" disabled={busy || rules.length >= MAX_ACTIVITY_RULES}
            onClick={() => change([...rules, { roleId: "", metric: "daily", threshold: 10 }])}>
            Adicionar regra
          </AceButton>
        </AceCardContent>
      </AceCard>
      {rules.map((rule, index) => {
        const update = (patch: Partial<ActivityRule>) =>
          change(rules.map((item, i) => i === index ? { ...item, ...patch } : item));
        const label = rule.metric === "top" ? "Posição máxima no ranking do dia"
          : rule.metric === "peak" ? "Mensagens em 10 minutos" : "Mensagens no dia";
        return (
          <AceCard key={index} variant="outline" className="ace-card-pad-lg">
            <AceCardHeader>
              <div className="dash-head-row">
                <AceCardTitle>Regra {index + 1}</AceCardTitle>
                <AceButton variant="outline" size="sm" disabled={busy}
                  aria-label={`Remover regra ${index + 1}`}
                  onClick={() => change(rules.filter((_, i) => i !== index))}>Remover</AceButton>
              </div>
            </AceCardHeader>
            <AceCardContent className="dash-stack dash-gap-5">
              <AceFieldGroup>
                <span className="dash-field-label">Cargo</span>
                <ResourceChoices label={`Cargo da regra ${index + 1}`} roles={roleMap}
                  ids={rule.roleId && !roleMap.has(rule.roleId) ? [...ids, rule.roleId] : ids}
                  selected={[rule.roleId]} toggle={id => update({ roleId: rule.roleId === id ? "" : id })} />
              </AceFieldGroup>
              <AceSegmented aria-label={`Requisito da regra ${index + 1}`} value={rule.metric}
                onValueChange={value => update({ metric: value as ActivityRule["metric"] })} fill>
                <AceSegmentedItem value="daily">Dia</AceSegmentedItem>
                <AceSegmentedItem value="peak">Pico</AceSegmentedItem>
                <AceSegmentedItem value="top">Ranking</AceSegmentedItem>
              </AceSegmented>
              <AceFieldGroup>
                <label className="dash-field-label" htmlFor={`threshold-${index}`}>{label}</label>
                <AceNumberInput id={`threshold-${index}`} label={label.toLowerCase()} min={1} max={rule.metric === "top" ? 100 : 10000}
                  disabled={busy} value={rule.threshold || ""} onValueChange={raw => update({ threshold: Number(raw) })} />
                {rule.metric === "top" && <span className="dash-hint">Quem sai do ranking perde o cargo. Em caso de empate, ganha quem alcançou o total primeiro.</span>}
              </AceFieldGroup>
            </AceCardContent>
          </AceCard>
        );
      })}
    </div>
  );
}
