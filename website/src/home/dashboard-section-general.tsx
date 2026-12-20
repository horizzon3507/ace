import type { Dispatch, SetStateAction } from "react";
import { AceFieldDescription, AceFieldGroup, AceFieldLabel, AceInput } from "@/brand/ace-ui";
import type { GuildSettings } from "@/home/dashboard-model";

export function DashboardSectionGeneral({ draft, setDraft }: {
  readonly draft: GuildSettings;
  readonly setDraft: Dispatch<SetStateAction<GuildSettings>>;
}) {
  return (
    <div className="dash-form-narrow">
      <AceFieldGroup name="guild-prefix">
        <AceFieldLabel>Prefixo dos comandos</AceFieldLabel>
        <AceInput
          maxLength={10}
          value={draft.prefix}
          onValueChange={(value) =>
            setDraft((prev) => ({ ...prev, prefix: value.replace(/\s+/g, "") }))
          }
          placeholder="a."
        />
        <AceFieldDescription>De 1 a 10 caracteres, sem espaços.</AceFieldDescription>
      </AceFieldGroup>
    </div>
  );
}
