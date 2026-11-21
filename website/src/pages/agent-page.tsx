import { useState } from "react";
import { AgentPreview } from "@/components/agent-preview";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { List, ListItem } from "@/components/lime/ui/list";
import { Segmented, SegmentedItem } from "@/components/lime/ui/segmented";
import { ACE_META } from "@/data/ace";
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

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 py-10 sm:px-6 sm:py-14">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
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

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            render={<a href={routeHref("docs", "agente-ia")} />}
            nativeButton={false}
          >
            Ver guia completo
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
        </div>
      </section>

      <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
          <div className="flex flex-col gap-3">
            <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg">
              Veja exemplos no chat
            </h2>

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
          </div>

          <Card>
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

        <div className="min-w-0 lg:col-span-7">
          <AgentPreview key={demoId} initialId={demoId} />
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AGENT_CAPABILITIES.map((item) => (
            <Card key={item.id} variant="surface" className="gap-2 p-5">
              <CardHeader>
                <CardTitle className="text-base">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-normal text-fg-2">
                {item.description}
              </CardContent>
            </Card>
          ))}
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
