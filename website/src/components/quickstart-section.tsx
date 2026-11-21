import { Code, CodeBlock } from "@/components/quartz/ui/code-block";
import { CopyButton } from "@/components/quartz/ui/copy-button";
import {
  DataList,
  DataListItem,
  DataListLabel,
  DataListValue,
} from "@/components/quartz/ui/data-list";
import {
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeader,
  PanelMeta,
  PanelTitle,
} from "@/components/quartz/ui/panel";
import { Status } from "@/components/quartz/ui/status";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/quartz/ui/tabs";
import {
  ACE_META,
  BOT_INSTALL_COMMANDS,
  WEBSITE_DEV_COMMANDS,
} from "@/data/ace";

export function QuickstartSection() {
  return (
    <section
      id="instalar"
      aria-labelledby="quickstart-heading"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      <div className="lg:col-span-5">
        <Panel aria-labelledby="quickstart-heading">
          <PanelHeader>
            <PanelTitle id="quickstart-heading">Resumo técnico</PanelTitle>
            <PanelMeta>{ACE_META.framework}</PanelMeta>
          </PanelHeader>
          <PanelBody>
            <DataList variant="plain" size="sm">
              <DataListItem>
                <DataListLabel>Estado</DataListLabel>
                <DataListValue>
                  <Status status="ok">Online</Status>
                </DataListValue>
              </DataListItem>
              <DataListItem>
                <DataListLabel>Prefixo</DataListLabel>
                <DataListValue className="flex items-center gap-2">
                  <Code>{ACE_META.defaultPrefix}</Code>
                  <CopyButton
                    value={`${ACE_META.defaultPrefix}ajuda`}
                    label="comando de ajuda"
                  />
                </DataListValue>
              </DataListItem>
              <DataListItem>
                <DataListLabel>Agente IA</DataListLabel>
                <DataListValue>
                  Menção com <Code>@Ace</Code>, reply ou DM
                </DataListValue>
              </DataListItem>
              <DataListItem>
                <DataListLabel>Runtime</DataListLabel>
                <DataListValue>{ACE_META.runtime}</DataListValue>
              </DataListItem>
              <DataListItem>
                <DataListLabel>Licença</DataListLabel>
                <DataListValue>{ACE_META.licenseName}</DataListValue>
              </DataListItem>
            </DataList>
          </PanelBody>
          <PanelFooter>
            <span className="type-label-sm text-text-2">
              Prefixo ajustável por servidor com <Code>a.setprefix</Code>.
            </span>
          </PanelFooter>
        </Panel>
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:col-span-7">
        <Tabs defaultValue="bot">
          <TabsList aria-label="Ambiente local">
            <TabsTrigger value="bot">Rodar o bot</TabsTrigger>
            <TabsTrigger value="site">Rodar o site</TabsTrigger>
          </TabsList>

          <TabsContent value="bot" keepMounted className="flex flex-col gap-3 pt-3">
            <CodeBlock
              command={[...BOT_INSTALL_COMMANDS]}
              copyLabel="comandos de instalação do bot"
            />
            <p className="type-body-sm text-text-2">
              Preencha <Code>FLUXER_BOT_TOKEN</Code> no arquivo <Code>.env</Code>.
              Sem <Code>CF_ACCOUNT_ID</Code> e <Code>CF_API_TOKEN</Code>, o agente
              de IA permanece desativado automaticamente.
            </p>
          </TabsContent>

          <TabsContent value="site" keepMounted className="flex flex-col gap-3 pt-3">
            <CodeBlock
              command={[...WEBSITE_DEV_COMMANDS]}
              copyLabel="comandos locais do site"
            />
            <p className="type-body-sm text-text-2">
              O site roda isolado em <Code>website/</Code> com Bun, React,
              TypeScript, Tailwind CSS v4 e o sistema de design Quartz.
            </p>
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}
