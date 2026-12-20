import type { Dispatch, SetStateAction } from "react";
import {
  AceButton, AceCard, AceCardContent, AceCardDescription, AceCardHeader, AceCardTitle,
  AceFieldGroup, AceFieldLabel, AceInput, AceSwitch,
} from "@/brand/ace-ui";
import {
  AUTOROLE_META, ID_RE,
  type AutoroleCategory, type GuildSettings,
} from "@/home/dashboard-model";
import { ResourceChoices } from "@/home/resource-choices";
import type { RoleChoiceMap } from "@/home/dashboard-hooks";

export function DashboardSectionAutorole({ draft, setDraft, isLive, roleMap, customRole, setCustomRole, inputHint, setInputHint }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
  readonly isLive: boolean;
  readonly roleMap: RoleChoiceMap;
  readonly customRole: string;
  readonly setCustomRole: (value: string) => void;
  readonly inputHint: string | null;
  readonly setInputHint: (value: string | null) => void;
}) {
  const setAutoroleEnabled = (category: AutoroleCategory, enabled: boolean) => {
    setDraft((prev) => ({
      ...prev,
      autorole: {
        ...prev.autorole,
        [category]: enabled
          ? Array.isArray(prev.autorole[category]) && prev.autorole[category].length > 0
            ? prev.autorole[category]
            : []
          : "off",
      },
    }));
  };

  const toggleAutoroleItem = (category: AutoroleCategory, roleId: string) => {
    setDraft((prev) => {
      const current = prev.autorole[category];
      const list = Array.isArray(current) ? current : [];
      const exists = list.includes(roleId);
      const next = exists
        ? list.filter((item) => item !== roleId)
        : [...list, roleId].slice(0, 15);
      return {
        ...prev,
        autorole: {
          ...prev.autorole,
          [category]: next,
        },
      };
    });
  };

  const addCustomAutorole = (category: AutoroleCategory) => {
    const clean = customRole.trim();
    if (!clean) return;
    if (isLive && !ID_RE.test(clean)) {
      setInputHint("Informe o ID numérico do cargo.");
      return;
    }
    setInputHint(null);
    const formatted = clean.startsWith("@") || ID_RE.test(clean) ? clean : `@${clean}`;
    const roles = draft.autorole[category];
    if (roles !== "off" && roles.length >= 15) return setInputHint("Selecione até 15 cargos por grupo.");
    if (roles === "off" || !roles.includes(formatted)) toggleAutoroleItem(category, formatted);
    setCustomRole("");
  };

  return (
    <div className="dash-stack dash-gap-4">
      {AUTOROLE_META.map((cat) => {
        const value = draft.autorole[cat.key];
        const enabled = Array.isArray(value);
        const activeRoles = Array.isArray(value) ? value : [];
        const roleChoices = [
          ...new Set([
            ...roleMap.keys(),
            ...activeRoles,
          ]),
        ];

        return (
          <AceCard key={cat.key} variant="outline" className="ace-card-pad-lg">
            <AceCardHeader>
              <div className="dash-head-row">
                <div>
                  <AceCardTitle>{cat.title}</AceCardTitle>
                  <AceCardDescription>{cat.description}</AceCardDescription>
                </div>
                <AceSwitch
                  aria-label={`Autorole para ${cat.title}`}
                  checked={enabled}
                  onCheckedChange={(checked) =>
                    setAutoroleEnabled(cat.key, checked)
                  }
                />
              </div>
            </AceCardHeader>

            {enabled && (
              <AceCardContent className="dash-stack dash-gap-3">
                {roleChoices.length > 0 ? (
                  <ResourceChoices
                    ids={roleChoices}
                    selected={activeRoles}
                    label={`Cargos para ${cat.title}`}
                    roles={roleMap}
                    toggle={(id) => toggleAutoroleItem(cat.key, id)}
                    limit={15}
                  />
                ) : (
                  <p className="dash-caption">
                    Nenhum cargo carregado ainda. Informe o ID numérico abaixo.
                  </p>
                )}
              </AceCardContent>
            )}
          </AceCard>
        );
      })}

      <AceCard variant="surface" className="ace-card-pad-md">
        <div className="dash-stack dash-gap-2">
          <div className="dash-role-add-row">
            <div className="dash-role-field">
              <AceFieldGroup name="custom-role">
                <AceFieldLabel>Adicionar cargo por ID numérico</AceFieldLabel>
                <AceInput
                  value={customRole}
                  onValueChange={(val) => {
                    setCustomRole(val);
                    if (inputHint) setInputHint(null);
                  }}
                  placeholder="ID numérico do cargo"
                />
              </AceFieldGroup>
            </div>
            <AceButton
              variant="outline"
              size="sm"
              onClick={() => addCustomAutorole("user")}
            >
              + Pessoas
            </AceButton>
            <AceButton
              variant="outline"
              size="sm"
              onClick={() => addCustomAutorole("app")}
            >
              + Bots
            </AceButton>
            <AceButton
              variant="outline"
              size="sm"
              onClick={() => addCustomAutorole("all")}
            >
              + Todos
            </AceButton>
          </div>
          {inputHint && (
            <p role="alert" className="dash-hint dash-hint-error">
              {inputHint}
            </p>
          )}
        </div>
      </AceCard>
    </div>
  );
}
