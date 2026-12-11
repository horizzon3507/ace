import { useState } from "react";
import { AgentPreview } from "@/components/agent-preview";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { List, ListItem } from "@/components/lime/ui/list";
import { Segmented, SegmentedItem } from "@/components/lime/ui/segmented";
import { useLiveBotStatus } from "@/lib/live-status";
import { routeHref } from "@/lib/router";

type AgentCapability = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
};

const AGENT_CAPABILITIES: readonly AgentCapability[] = [
  {
    id: "charts",
    title: "Gráficos e imagens",
    description:
      "Peça gráficos, comparações, diagramas ou ilustrações e receba a imagem pronta no canal.",
  },
  {
    id: "search",
    title: "Pesquisa na internet",
    description:
      "Tire dúvidas, confira notícias e receba respostas resumidas com links das fontes.",
  },
  {
    id: "weather",
    title: "Previsão do tempo",
    description:
      "Consulte a temperatura atual e a previsão para qualquer cidade sem sair do chat.",
  },
  {
    id: "market",
    title: "Cotações em tempo real",
    description:
      "Acompanhe dólar, bolsas, ações e criptomoedas com atualização na hora.",
  },
  {
    id: "sports",
    title: "Esportes ao vivo",
    description:
      "Veja placares, horários das próximas partidas e classificações dos campeonatos.",
  },
  {
    id: "math",
    title: "Contas e conversões",
    description:
      "Resolva cálculos rápidos e converta medidas ou moedas direto na conversa.",
  },
];

export function AgentPage() {
  const [demoId, setDemoId] = useState("canvas");
  const liveStatus = useLiveBotStatus();
  const aiRuntime = liveStatus?.ai;

  const runtimeModels = aiRuntime
    ? ([
        { id: "providers", label: "Provedores", value: aiRuntime.providerLabel },
        { id: "ultraFast", label: "Ultra-rápido", value: aiRuntime.models.ultraFast },
        { id: "fast", label: "Rápido", value: aiRuntime.models.fast },
        { id: "deep", label: "Profundo", value: aiRuntime.models.deep },
        {
          id: "classifier",
          label: "Classificador",
          value: aiRuntime.models.classifier,
        },
      ] as const)
    : null;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 py-10 sm:px-6 sm:py-14">
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
            Converse com o Ace
          </h1>
          <p className="max-w-prose text-base text-fg-2">
            Chame <span className="font-mono">@Ace</span> em qualquer canal,
            responda uma mensagem dele ou mande uma DM. Ele conversa no ritmo do
            seu servidor e ajuda com pesquisas, clima, placares e gráficos.
          </p>
        </div>

        {aiRuntime && runtimeModels && (
          <div
            aria-live="polite"
            className="flex flex-col gap-3 rounded-panel border border-line bg-surface px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-medium text-fg-2">
                Runtime da IA
              </span>
              <Badge variant={aiRuntime.enabled ? "success" : "neutral"}>
                {aiRuntime.enabled ? "ativo" : "indisponível"}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
              {runtimeModels.map((entry) => (
                <div key={entry.id} className="flex items-baseline gap-1.5">
                  <span className="text-fg-3">{entry.label}</span>
                  <span className="font-mono text-fg">{entry.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-5">
        <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg">
          Veja exemplos no chat
        </h2>

        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
            <Segmented
              aria-label="Selecionar exemplo de conversa com o Ace"
              value={demoId}
              onValueChange={setDemoId}
              fill
            >
              <SegmentedItem value="canvas">Gráficos</SegmentedItem>
              <SegmentedItem value="weather">Clima</SegmentedItem>
              <SegmentedItem value="market">Cotações</SegmentedItem>
              <SegmentedItem value="deep">Pesquisa</SegmentedItem>
            </Segmented>

            <Card className="flex-1">
              <CardHeader>
                <CardTitle>Como chamar no servidor</CardTitle>
              </CardHeader>
              <CardContent>
                <List className="-mx-4">
                  <ListItem
                    title="Mencione @Ace"
                    description="Faça sua pergunta direto em qualquer canal do servidor."
                  />
                  <ListItem
                    title="Responda uma mensagem dele"
                    description="Continue a conversa de onde parou sem precisar repetir o contexto."
                  />
                  <ListItem
                    title="Envie uma DM"
                    description="Converse no privado quando quiser testar ideias com calma."
                  />
                </List>
              </CardContent>
            </Card>
          </div>

          <div className="flex min-w-0 lg:col-span-7">
            <AgentPreview key={demoId} initialId={demoId} className="w-full" />
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg">
            O que você pode pedir
          </h2>
          <p className="max-w-prose text-base text-fg-2">
            Tudo acontece no mesmo papo, sem precisar decorar comandos extras.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <Card variant="outline" className="gap-4 p-6 lg:col-span-5">
            <img
              src="./assets/expressions/ace-09-empolgado.png"
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0"
            />
            <CardHeader>
              <CardTitle className="text-lg">
                {AGENT_CAPABILITIES[0]!.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-normal text-fg-2">
              {AGENT_CAPABILITIES[0]!.description}
            </CardContent>
          </Card>

          <div className="min-w-0 lg:col-span-7">
            <List variant="grouped">
              {AGENT_CAPABILITIES.slice(1).map((item) => (
                <ListItem
                  key={item.id}
                  title={item.title}
                  description={item.description}
                />
              ))}
            </List>
          </div>
        </div>
      </section>

      <section className="flex flex-col items-start justify-between gap-4 rounded-sheet bg-surface p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-fg">
            Quer conferir os detalhes de configuração?
          </h2>
          <p className="text-sm text-fg-2">
            Toda a parte de instalação e ajustes avançados fica organizada na
            documentação.
          </p>
        </div>

        <Button
          variant="outline"
          render={<a href={routeHref("docs", "agente-ia")} />}
          nativeButton={false}
        >
          Abrir documentação
        </Button>
      </section>
    </main>
  );
}
