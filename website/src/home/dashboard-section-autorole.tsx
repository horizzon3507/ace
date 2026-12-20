import type { Dispatch, SetStateAction } from "react";
import {
  AceCard, AceCardContent, AceCardDescription, AceCardHeader, AceCardTitle, AceSwitch,
} from "@/brand/ace-ui";
import {
  AUTOROLE_META,
  type AutoroleCategory, type GuildSettings,
} from "@/home/dashboard-model";
import { ResourceChoices } from "@/home/resource-choices";
import type { RoleChoiceMap } from "@/home/dashboard-hooks";

export function DashboardSectionAutorole({ draft, setDraft, roleMap }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
  readonly roleMap: RoleChoiceMap;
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
                    Nenhum cargo carregado ainda.
                  </p>
                )}
              </AceCardContent>
            )}
          </AceCard>
        );
      })}
    </div>
  );
}
