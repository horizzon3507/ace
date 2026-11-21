import { Button } from "@/components/quartz/ui/button";
import { ACE_META } from "@/data/ace";

export function SiteFooter() {
  return (
    <footer className="mt-8 w-full bg-page rule-top">
      <div className="mx-auto flex w-full max-w-(--container) flex-col gap-4 px-(--gutter-sm) py-6 sm:flex-row sm:items-center sm:justify-between sm:px-(--gutter)">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="type-label text-text-1">{ACE_META.name}</span>
          <span className="type-body-sm text-text-2">{ACE_META.version}</span>
          <span className="type-body-sm text-text-2">
            Licença {ACE_META.licenseName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            render={
              <a href={ACE_META.repoUrl} target="_blank" rel="noreferrer" />
            }
            nativeButton={false}
          >
            Repositório no GitHub
          </Button>
          <Button
            variant="ghost"
            size="sm"
            render={
              <a href={ACE_META.licenseUrl} target="_blank" rel="noreferrer" />
            }
            nativeButton={false}
          >
            Ler licença AGPL-3.0
          </Button>
          <Button
            variant="secondary"
            size="sm"
            render={
              <a href={ACE_META.inviteUrl} target="_blank" rel="noreferrer" />
            }
            nativeButton={false}
          >
            Adicionar ao Fluxer
          </Button>
        </div>
      </div>
    </footer>
  );
}
