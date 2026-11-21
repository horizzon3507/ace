import { useEffect, useState } from "react";
import { AgentSection } from "@/components/agent-section";
import { CommandsSection } from "@/components/commands-section";
import { QuickstartSection } from "@/components/quickstart-section";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/quartz/ui/badge";
import { Button } from "@/components/quartz/ui/button";
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderRow,
  PageHeaderStat,
  PageHeaderStats,
  PageHeaderTitle,
} from "@/components/quartz/ui/page-header";
import { ACE_COMMANDS, ACE_META, AI_MODELS, AI_TOOLS } from "@/data/ace";

export function App() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
  }, [dark]);

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader dark={dark} onToggleTheme={() => setDark((prev) => !prev)} />

      <main
        id="inicio"
        className="mx-auto flex w-full max-w-(--container) flex-1 flex-col gap-10 px-(--gutter-sm) py-8 sm:px-(--gutter)"
      >
        <PageHeader>
          <PageHeaderRow>
            <PageHeaderContent>
              <PageHeaderTitle>
                Ace <Badge kind="agent" label="Canary" />
              </PageHeaderTitle>
              <PageHeaderDescription>
                Bot multifuncional para o Fluxer com moderação, utilidades,
                prefixo por servidor e agente de IA multi-modelo com geração de
                gráficos em canvas.
              </PageHeaderDescription>
            </PageHeaderContent>

            <PageHeaderActions>
              <Button
                variant="secondary"
                render={
                  <a href={ACE_META.repoUrl} target="_blank" rel="noreferrer" />
                }
                nativeButton={false}
              >
                Ver código no GitHub
              </Button>
              <Button
                variant="primary"
                render={
                  <a
                    href={ACE_META.inviteUrl}
                    target="_blank"
                    rel="noreferrer"
                  />
                }
                nativeButton={false}
              >
                Adicionar ao Fluxer
              </Button>
            </PageHeaderActions>
          </PageHeaderRow>

          <PageHeaderStats>
            <PageHeaderStat
              label="Comandos"
              value={ACE_COMMANDS.length}
              detail="3 categorias"
            />
            <PageHeaderStat
              label="Ferramentas IA"
              value={AI_TOOLS.length}
              detail="Workers AI"
            />
            <PageHeaderStat
              label="Modelos ativos"
              value={AI_MODELS.length}
              detail="Roteamento Clef"
            />
            <PageHeaderStat
              label="Turnos paralelos"
              value={ACE_META.maxConcurrentAuthors}
              detail="Autores simultâneos"
            />
          </PageHeaderStats>
        </PageHeader>

        <CommandsSection />

        <AgentSection />

        <QuickstartSection />
      </main>

      <SiteFooter />
    </div>
  );
}
