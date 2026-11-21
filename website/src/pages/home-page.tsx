import { useState, type ReactNode } from "react";
import { Message } from "@/components/lime/ai/message";
import { ToolCall } from "@/components/lime/ai/tool-call";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { List, ListItem } from "@/components/lime/ui/list";
import { ACE_META } from "@/data/ace";
import { CHANGELOG_RELEASES } from "@/data/docs";
import { routeHref } from "@/lib/router";

type ChannelScene = {
  readonly id: string;
  readonly channel: string;
  readonly topic: string;
  readonly face: string;
  readonly userText: string;
  readonly toolStep?: { readonly label: string; readonly detail: string };
  readonly botContent: ReactNode;
};

type HighlightItem = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly face: string;
};

const HERO_BACK_FACES: readonly { readonly src: string; readonly alt: string }[] = [
  { src: "./assets/expressions/ace-02-feliz.png", alt: "Ace feliz" },
  { src: "./assets/expressions/ace-03-piscada.png", alt: "Ace piscando" },
  { src: "./assets/expressions/ace-09-empolgado.png", alt: "Ace empolgado" },
  { src: "./assets/expressions/ace-04-sonolento.png", alt: "Ace sonolento" },
];

const CHANNEL_SCENES: readonly ChannelScene[] = [
  {
    id: "papo-ia",
    channel: "#papo-ia",
    topic: "converse, tire dúvidas ou peça imagens direto no chat",
    face: "./assets/expressions/ace-01-normal.png",
    userText: "@Ace faz um gráfico comparando os jogos mais votados da semana",
    toolStep: {
      label: "Desenhou o gráfico em imagem",
      detail: "Pronto no chat",
    },
    botContent:
      "pronto, mandei a imagem aqui! se quiser trocar as cores ou adicionar outro jogo, é só avisar.",
  },
  {
    id: "geral",
    channel: "#geral",
    topic: "clima, cotações, placares e pesquisas com fontes",
    face: "./assets/expressions/ace-02-feliz.png",
    userText: "@Ace quanto tá o dólar hoje e vai chover em São Paulo?",
    toolStep: {
      label: "Buscou cotação e previsão do tempo",
      detail: "Com fontes",
    },
    botContent:
      "trouxe os dois pra você: dólar atualizado agora e previsão de chuva leve no fim da tarde em SP, com os links de referência logo abaixo.",
  },
  {
    id: "moderacao",
    channel: "#moderação",
    topic: "mantenha o servidor tranquilo em segundos",
    face: "./assets/expressions/ace-03-piscada.png",
    userText: "a.timeout @fulano 10m flood no chat",
    botContent: (
      <div className="flex flex-col gap-1">
        <span>
          <strong className="font-semibold">fulano</strong> foi{" "}
          <strong className="font-semibold">silenciado</strong> por{" "}
          <strong className="font-semibold">10m</strong>.
        </span>
        <span className="text-xs text-fg-3">
          ╰ Motivo: flood no chat | ID: 1284901234567890
        </span>
      </div>
    ),
  },
  {
    id: "midias",
    channel: "#mídias",
    topic: "baixe avatares, emojis e figurinhas do servidor",
    face: "./assets/expressions/ace-13-encantado.png",
    userText: "a.emojidump",
    botContent: (
      <span>
        Empacotei <strong className="font-semibold">42</strong> emojis em{" "}
        <code className="rounded-sm bg-surface-2 px-1.5 py-0.5 text-sm">
          emojis-servidor.zip
        </code>
        !
      </span>
    ),
  },
];

const COMMUNITY_HIGHLIGHTS: readonly HighlightItem[] = [
  {
    id: "fast",
    title: "Respostas rápidas no chat",
    description:
      "Sem menus longos ou comandos difíceis de decorar: chame no canal e receba ajuda na hora.",
    face: "./assets/expressions/ace-02-feliz.png",
  },
  {
    id: "useful",
    title: "Gráficos e dados ao vivo",
    description:
      "Peça comparações em imagem, previsão do tempo, cotações do dia ou resultados de jogos.",
    face: "./assets/expressions/ace-09-empolgado.png",
  },
  {
    id: "tidy",
    title: "Servidor organizado sem esforço",
    description:
      "Cargos automáticos para quem chega, moderação direta e backup fácil de emojis e figurinhas.",
    face: "./assets/expressions/ace-03-piscada.png",
  },
];

export function HomePage() {
  const [channelId, setChannelId] = useState("papo-ia");

  const scene =
    CHANNEL_SCENES.find((item) => item.id === channelId) ?? CHANNEL_SCENES[0]!;
  const latestRelease = CHANGELOG_RELEASES[0]!;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-20 px-4 py-10 sm:gap-28 sm:px-6 sm:py-16">
      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex min-w-0 flex-col items-start gap-6 lg:col-span-6">
          <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
            Oi, eu sou o Ace. Um bot leve e expressivo para o seu servidor no
            Fluxer.
          </h1>

          <p className="max-w-prose text-base leading-normal text-fg-2">
            Cuido da moderação, entrego cargos automáticos, organizo emojis e
            converso com sua comunidade sempre que alguém chama{" "}
            <span className="font-mono">@Ace</span>.
          </p>

          <div className="flex w-full flex-col items-stretch gap-3 pt-1 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              variant="primary"
              size="lg"
              className="w-full sm:w-auto"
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

            <Button
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
              render={<a href={routeHref("commands")} />}
              nativeButton={false}
            >
              Ver comandos
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 py-4 sm:flex-nowrap sm:gap-8 lg:col-span-6 lg:justify-end">
          <div className="flex items-center -space-x-3 sm:-space-x-4">
            {HERO_BACK_FACES.map((face) => (
              <img
                key={face.src}
                src={face.src}
                alt={face.alt}
                width={80}
                height={80}
                className="size-16 shrink-0 rounded-full ring-4 ring-page sm:size-20"
              />
            ))}
          </div>

          <img
            src="./assets/expressions/ace-principal-animado.png"
            alt="Ace animado"
            width={112}
            height={112}
            className="size-24 shrink-0 sm:size-28"
          />
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Dentro de um servidor do Fluxer
          </h2>
          <Button
            variant="ghost"
            size="sm"
            render={<a href={routeHref("agent")} />}
            nativeButton={false}
          >
            Conhecer o agente
          </Button>
        </div>

        <div className="grid grid-cols-1 overflow-hidden rounded-sheet border border-line bg-surface md:grid-cols-12">
          <div className="flex flex-col gap-2 border-b border-line p-4 md:col-span-4 md:border-e md:border-b-0 md:p-5">
            <span className="px-2 text-xs font-medium text-fg-3">
              Canais do servidor
            </span>
            <div className="grid grid-cols-2 gap-1.5 md:flex md:flex-col md:gap-1">
              {CHANNEL_SCENES.map((item) => {
                const active = item.id === scene.id;
                return (
                  <Button
                    key={item.id}
                    variant={active ? "secondary" : "ghost"}
                    className="w-full justify-start font-mono"
                    aria-pressed={active}
                    onClick={() => setChannelId(item.id)}
                  >
                    {item.channel}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-5 bg-page p-5 sm:p-8 md:col-span-8">
            <div className="flex items-center gap-3 border-b border-line pb-4">
              <img
                src={scene.face}
                alt=""
                width={36}
                height={36}
                className="size-9 shrink-0"
              />
              <div className="flex min-w-0 flex-col">
                <span className="font-mono text-sm font-semibold text-fg">
                  {scene.channel}
                </span>
                <span className="text-xs text-fg-2">{scene.topic}</span>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <Message from="user">
                <span className="sr-only">Você: </span>
                {scene.userText}
              </Message>

              {scene.toolStep && (
                <div aria-live="polite">
                  <ToolCall
                    status="done"
                    label={scene.toolStep.label}
                    detail={scene.toolStep.detail}
                  />
                </div>
              )}

              <Message name="Ace">{scene.botContent}</Message>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-7">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Sem menu travado. Só chamar no chat.
          </h2>
          <p className="max-w-prose text-base leading-normal text-fg-2">
            Quando você menciona <span className="font-mono">@Ace</span>,
            responde uma mensagem dele ou manda uma DM, ele conversa no ritmo do
            seu servidor: pesquisa na internet com fontes, checa o clima,
            acompanha placares e cria gráficos em imagem.
          </p>
          <p className="max-w-prose text-base leading-normal text-fg-2">
            Se só mandar <span className="font-mono">@Ace</span> sem texto, ele
            te lembra o prefixo do servidor e como abrir a ajuda.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="solid"
              render={<a href={routeHref("agent")} />}
              nativeButton={false}
            >
              Conhecer o agente
            </Button>
            <Button
              variant="ghost"
              render={<a href={routeHref("docs", "agente-ia")} />}
              nativeButton={false}
            >
              Ver guia da IA
            </Button>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <List variant="grouped">
            <ListItem
              title="Moderação simples"
              description="Expulse, silencie, tranque canais e limpe o chat em segundos"
              href={routeHref("docs", "moderacao")}
            />
            <ListItem
              title="Do jeito do seu servidor"
              description="Escolha o prefixo que preferir e dê cargos automáticos para quem chegar"
              href={routeHref("docs", "prefixo-autorole")}
            />
            <ListItem
              title="Avatares, emojis e figurinhas"
              description="Veja imagens em alta qualidade e baixe todos os emojis de uma vez"
              href={routeHref("commands")}
            />
            <ListItem
              title="Código aberto e gratuito"
              description="Quer ter o seu próprio Ace? O projeto é aberto e fácil de rodar por conta própria"
              href={routeHref("docs", "inicio")}
            />
          </List>
        </div>
      </section>

      <section className="flex flex-col gap-8 rounded-sheet bg-surface p-6 sm:p-10">
        <div className="flex flex-col gap-2">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Feito para o dia a dia da sua comunidade
          </h2>
          <p className="max-w-prose text-base leading-normal text-fg-2">
            Tudo que um servidor precisa em um único bot, sem poluir os canais.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {COMMUNITY_HIGHLIGHTS.map((item) => (
            <div key={item.id} className="flex min-w-0 flex-col items-start gap-3">
              <img
                src={item.face}
                alt=""
                width={48}
                height={48}
                className="size-12 shrink-0"
              />
              <h3 className="text-base leading-snug font-semibold text-fg">
                {item.title}
              </h3>
              <p className="text-sm leading-normal text-fg-2">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Última atualização
          </h2>
          <a
            href={routeHref("changelog")}
            className="inline-flex min-h-6 items-center rounded-sm text-sm font-medium text-fg-2 underline-offset-4 hover:text-fg hover:underline"
          >
            Ver histórico completo
          </a>
        </div>

        <Card variant="outline" className="p-6 sm:p-8">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                <span className="font-mono">{latestRelease.version}</span>
              </CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="accent">{latestRelease.channel}</Badge>
                <span className="text-sm text-fg-2">{latestRelease.date}</span>
              </div>
            </div>
            <CardDescription>{latestRelease.summary}</CardDescription>
          </CardHeader>

          <CardContent>
            <ul className="flex list-disc flex-col gap-2 ps-5 text-sm leading-normal text-fg-2">
              {latestRelease.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <Card variant="glow" className="h-full justify-between gap-6 p-6 sm:p-8 lg:p-10">
            <div className="flex flex-col gap-3">
              <CardHeader>
                <CardTitle className="text-balance text-xl sm:text-2xl">
                  Coloque o Ace no seu servidor
                </CardTitle>
              </CardHeader>
              <CardContent className="max-w-prose text-base leading-normal">
                Leve o Ace para a sua comunidade e comece a usar na hora para
                conversar no chat, gerar imagens e organizar o servidor.
              </CardContent>
            </div>
            <CardFooter className="flex flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                variant="solid"
                size="lg"
                className="w-full sm:w-auto"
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
              <a
                href={routeHref("commands")}
                className="inline-flex min-h-6 items-center justify-center rounded-sm text-sm font-medium underline underline-offset-4 hover:opacity-80"
              >
                Lista de comandos
              </a>
            </CardFooter>
          </Card>
        </div>

        <div className="min-w-0 lg:col-span-5">
          <Card variant="outline" className="h-full justify-between gap-6 p-6 sm:p-8 lg:p-10">
            <div className="flex flex-col gap-3">
              <CardHeader>
                <CardTitle className="text-balance text-xl">
                  Quer rodar o seu próprio Ace?
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-normal text-fg-2">
                O projeto é totalmente aberto e gratuito. Se quiser personalizar
                tudo do seu jeito, siga o passo a passo e coloque o bot no ar por
                conta própria.
              </CardContent>
            </div>
            <CardFooter className="flex flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                render={<a href={routeHref("docs", "inicio")} />}
                nativeButton={false}
              >
                Ver passo a passo
              </Button>
              <a
                href={ACE_META.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-6 items-center justify-center rounded-sm text-sm font-medium text-fg-2 underline underline-offset-4 hover:text-fg"
              >
                Abrir GitHub
              </a>
            </CardFooter>
          </Card>
        </div>
      </section>
    </main>
  );
}
