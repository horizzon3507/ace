import { AceButton } from "@/brand/ace-ui";
import { guildHref, type DashboardSection } from "@/home/dashboard-navigation";

export function DashboardSaveBar({ issue, busy, saving, draftId, onReset, onSave }: {
  readonly issue: { readonly section: DashboardSection; readonly text: string } | null;
  readonly busy: boolean;
  readonly saving: boolean;
  readonly draftId: string;
  readonly onReset: () => void;
  readonly onSave: () => void;
}) {
  return (
    <div className="dash-save" aria-label="Alterações no servidor">
      {issue ? (
        <span role="alert"><a href={guildHref(draftId, issue.section)}>{issue.text}</a></span>
      ) : <span className="dash-unsaved">Alterações não salvas</span>}
      <div className="dash-inline">
        <AceButton
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={onReset}
        >
          Descartar
        </AceButton>
        <AceButton
          variant="primary"
          size="sm"
          pending={saving}
          disabled={busy || Boolean(issue)}
          onClick={onSave}
        >
          Salvar alterações
        </AceButton>
      </div>
    </div>
  );
}
