import { Badge } from "@/components/quartz/ui/badge";
import { Code } from "@/components/quartz/ui/code-block";
import {
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeader,
  PanelMeta,
  PanelTitle,
} from "@/components/quartz/ui/panel";
import { AI_MODELS, AI_TOOLS } from "@/data/ace";

const MODEL_TIER_LABEL: Readonly<Record<string, string>> = {
  classifier: "Roteador",
  ultra_fast: "26B A4B",
  agent: "Ferramentas",
  deep: "120B",
};

export function AgentSection() {
  return (
    <section
      id="agente"
      aria-label="Agente de IA do Ace"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12"
    >
      <div className="lg:col-span-5">
        <Panel aria-labelledby="ai-models-title">
          <PanelHeader>
            <PanelTitle id="ai-models-title">Roteamento multi-modelo</PanelTitle>
            <PanelMeta>Workers AI</PanelMeta>
          </PanelHeader>
          <PanelBody>
            <ul role="list" aria-labelledby="ai-models-title">
              {AI_MODELS.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-1 px-3 py-3 rule-row"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="type-label text-text-1">
                      {item.profile}
                    </span>
                    <Badge
                      kind={item.kind}
                      label={MODEL_TIER_LABEL[item.id] ?? item.id}
                      size="sm"
                    />
                  </div>
                  <div className="min-w-0 truncate">
                    <Code variant="plain">{item.model}</Code>
                  </div>
                  <p className="type-body-sm text-text-2">{item.role}</p>
                </li>
              ))}
            </ul>
          </PanelBody>
          <PanelFooter>
            <p className="type-body-sm text-text-2">
              Pool multi-conta com failover e cooldown respeitando Retry-After.
            </p>
          </PanelFooter>
        </Panel>
      </div>

      <div className="lg:col-span-7">
        <Panel aria-labelledby="ai-tools-title">
          <PanelHeader>
            <PanelTitle id="ai-tools-title">Ferramentas integradas</PanelTitle>
            <PanelMeta>{AI_TOOLS.length}</PanelMeta>
          </PanelHeader>
          <PanelBody>
            <ul role="list" aria-labelledby="ai-tools-title">
              {AI_TOOLS.map((tool) => (
                <li
                  key={tool.id}
                  className="flex flex-col gap-1 px-3 py-3 rule-row"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Code variant="plain">{tool.name}</Code>
                    <Badge
                      kind={tool.kind}
                      label={<span className="truncate">{tool.source}</span>}
                      className="max-w-full"
                      size="sm"
                    />
                  </div>
                  <p className="type-body-sm text-text-2">{tool.summary}</p>
                </li>
              ))}
            </ul>
          </PanelBody>
          <PanelFooter>
            <p className="type-body-sm text-text-2">
              Acione mencionando <Code>@Ace</Code>, respondendo uma mensagem ou
              por DM.
            </p>
          </PanelFooter>
        </Panel>
      </div>
    </section>
  );
}
