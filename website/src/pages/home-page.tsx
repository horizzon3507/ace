import { useState } from "react";
import { Message } from "@/components/lime/ai/message";
import { ToolCall } from "@/components/lime/ai/tool-call";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { CopyButton } from "@/components/lime/ui/copy-button";
import { Segmented, SegmentedItem } from "@/components/lime/ui/segmented";
import { ACE_META } from "@/data/ace";
import { routeHref } from "@/lib/router";

type ShowcaseScene = {
  readonly id: string;
  readonly channel: string;
  readonly face: string;
  readonly userPrompt: string;
  readonly step?: { readonly label: string; readonly detail: string };
  readonly aceReply: string;
  readonly copyCommand: string;
};

type AceMood = {
  readonly id: string;
  readonly label: string;
  readonly src: string;
  readonly line: string;
};

const SHOWCASE_SCENES: readonly ShowcaseScene[] = [
  {
    id: "ia",
    channel: "#geral",
    face: "./assets/expressions/ace-09-empolgado.png",
    userPrompt: "@Ace como está o clima em Curitiba e faz um resumo rápido?",
    step: {
      label: "Consultou previsão atual com weather",
      detail: "Open-Meteo",
    },
    aceReply:
      "em Curitiba agora faz 19 graus com céu parcialmente nublado e máxima de 23 para a tarde. chance baixa de chuva, dá pra sair tranquilo.",
    copyCommand: "@Ace como está o clima em Curitiba agora?",
  },
  {
    id: "mod",
    channel: "#moderação",
    face: "./assets/expressions/ace-03-piscada.png",
    userPrompt: "a.lock #geral pausa rápida",
    aceReply:
      "trancado. o canal #geral não recebe novas mensagens até você mandar um a.unlock.",
    copyCommand: "a.lock #geral",
  },
  {
    id: "midia",
    channel: "#emojis",
    face: "./assets/expressions/ace-13-encantado.png",
    userPrompt: "a.emojidump",
    aceReply:
      "pronto! empacotei todos os 42 emojis do servidor em emojis.zip e anexei aqui no canal.",
    copyCommand: "a.emojidump",
  },
];

const ACE_MOODS: readonly AceMood[] = [
  {
    id: "feliz",
    label: "Feliz",
    src: "./assets/expressions/ace-02-feliz.png",
    line: "heey! me bota no servidor e manda um a.ajuda.",
  },
  {
    id: "piscada",
    label: "Piscada",
    src: "./assets/expressions/ace-03-piscada.png",
    line: "prefixo a. não combina? troca na hora com a.setprefix.",
  },
  {
    id: "empolgado",
    label: "Empolgado",
    src: "./assets/expressions/ace-09-empolgado.png",
    line: "menciona @Ace que eu pesquiso e desenho gráficos em PNG.",
  },
  {
    id: "encantado",
    label: "Encantado",
    src: "./assets/expressions/ace-13-encantado.png",
    line: "a.emojidump e a.stickerdump baixam tudo do servidor em zip.",
  },
  {
    id: "pensativo",
    label: "Pensativo",
    src: "./assets/expressions/ace-12-pensativo.png",
    line: "clima, dólar, futebol ou limpeza no chat. só chamar.",
  },
];

export function HomePage() {
  const [sceneId, setSceneId] = useState("ia");
  const [moodIndex, setMoodIndex] = useState(0);

  const scene =
    SHOWCASE_SCENES.find((item) => item.id === sceneId) ?? SHOWCASE_SCENES[0]!;
  const mood = ACE_MOODS[moodIndex]!;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-20 px-4 py-12 sm:gap-28 sm:px-6 sm:py-20">
      <section className="mx-auto flex w-full max-w-4xl flex-col items-center gap-8 text-center">
        <div className="flex items-center justify-center gap-4">
          <img
            src="./assets/expressions/ace-03-piscada.png"
            alt=""
            width={48}
            height={48}
            className="hidden size-12 shrink-0 sm:block"
          />
          <img
            src="./assets/expressions/ace-02-feliz.png"
            alt="Ace sorrindo"
            width={96}
            height={96}
            className="size-24 shrink-0"
          />
          <img
            src="./assets/expressions/ace-09-empolgado.png"
            alt=""
            width={48}
            height={48}
            className="hidden size-12 shrink-0 sm:block"
          />
        </div>

        <div className="flex flex-col items-center gap-4">
          <h1 className="max-w-3xl text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
            Um bot alegre e rápido que coloca sua comunidade no Fluxer em
            primeiro lugar.
          </h1>
          <p className="max-w-xl text-base leading-normal text-fg-2">
            Moderação sem complicação, utilidades para o dia a dia e um agente
            de IA que conversa, pesquisa e cria gráficos direto no chat.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            size="lg"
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
            render={<a href={routeHref("commands")} />}
            nativeButton={false}
          >
            Explorar comandos
          </Button>
        </div>

        <div className="mt-4 w-full max-w-2xl text-start">
          <Card variant="raised">
            <CardHeader className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={scene.face}
                    alt=""
                    width={36}
                    height={36}
                    className="size-9 shrink-0"
                  />
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium text-fg">
                      {scene.channel}
                    </span>
                    <Badge variant="accent">Fluxer</Badge>
                  </div>
                </div>

                <Segmented
                  aria-label="Escolher cena do Ace no Fluxer"
                  size="sm"
                  value={sceneId}
                  onValueChange={setSceneId}
                >
                  <SegmentedItem value="ia">Papo IA</SegmentedItem>
                  <SegmentedItem value="mod">Moderação</SegmentedItem>
                  <SegmentedItem value="midia">Mídias</SegmentedItem>
                </Segmented>
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              <Message from="user">
                <span className="sr-only">Você: </span>
                {scene.userPrompt}
              </Message>

              {scene.step && (
                <div aria-live="polite">
                  <ToolCall
                    status="done"
                    label={scene.step.label}
                    detail={scene.step.detail}
                  />
                </div>
              )}

              <Message
                name="Ace"
                actions={
                  <CopyButton
                    value={scene.copyCommand}
                    label="Copiar comando de exemplo"
                    size="icon-sm"
                  />
                }
              >
                {scene.aceReply}
              </Message>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="rounded-sheet bg-accent-wash p-8 sm:p-14">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-4 md:col-span-7">
            <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
              Um papo que acompanha o seu ritmo
            </h2>
            <p className="max-w-prose text-base leading-normal text-fg-2">
              Nada de comandos difíceis para falar com a IA. Mencione{" "}
              <span className="font-mono">@Ace</span>, responda uma mensagem
              dele ou chame na DM para pesquisar na web, olhar clima e bolsa ou
              gerar gráficos em PNG.
            </p>
            <div className="pt-2">
              <Button
                variant="solid"
                render={<a href={routeHref("agent")} />}
                nativeButton={false}
              >
                Conhecer o agente IA
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-4 md:col-span-5">
            <img
              src="./assets/expressions/ace-09-empolgado.png"
              alt="Ace empolgado"
              width={128}
              height={128}
              className="size-32 shrink-0"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <Badge variant="outline">Clima</Badge>
              <Badge variant="outline">Web com fontes</Badge>
              <Badge variant="outline">Gráficos PNG</Badge>
              <Badge variant="outline">Esportes</Badge>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-sheet bg-surface p-8 sm:p-14">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
          <div className="order-2 flex flex-col items-center justify-center gap-4 md:order-1 md:col-span-5">
            <img
              src="./assets/expressions/ace-03-piscada.png"
              alt="Ace piscando"
              width={128}
              height={128}
              className="size-32 shrink-0"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <Badge variant="outline">a.setprefix</Badge>
              <Badge variant="outline">a.autorole</Badge>
              <Badge variant="outline">a.timeout</Badge>
              <Badge variant="outline">a.clear</Badge>
            </div>
          </div>

          <div className="order-1 flex flex-col gap-4 md:order-2 md:col-span-7">
            <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
              Sua comunidade, suas regras
            </h2>
            <p className="max-w-prose text-base leading-normal text-fg-2">
              Troque o prefixo em cada servidor, entregue cargos automáticos
              separados para pessoas e bots, e modere canais com comandos curtos
              que respeitam a hierarquia do seu time.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                variant="solid"
                render={<a href={routeHref("commands")} />}
                nativeButton={false}
              >
                Ver todos os 25 comandos
              </Button>
              <Button
                variant="ghost"
                render={<a href={routeHref("docs", "moderacao")} />}
                nativeButton={false}
              >
                Guia de moderação
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-sheet bg-surface p-8 sm:p-14">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-4 md:col-span-7">
            <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
              Expressivo, leve e feito sob medida
            </h2>
            <p className="max-w-prose text-base leading-normal text-fg-2">
              O Ace fala curto em português, baixa avatares e banners em
              resolução máxima e empacota todos os emojis e stickers do servidor
              em um arquivo zip pronto para guardar.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() =>
                  setMoodIndex((prev) => (prev + 1) % ACE_MOODS.length)
                }
              >
                Trocar expressão ({mood.label})
              </Button>
              <Button
                variant="ghost"
                render={<a href={routeHref("docs", "marca")} />}
                nativeButton={false}
              >
                Manual de marca
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-4 md:col-span-5">
            <img
              src={mood.src}
              alt={`Ace com expressão ${mood.label.toLowerCase()}`}
              width={128}
              height={128}
              className="size-32 shrink-0"
            />
            <p className="max-w-xs rounded-panel bg-page px-4 py-3 text-center text-sm text-fg-2">
              {mood.line}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-sheet border border-line bg-page p-8 sm:p-14">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="flex flex-col gap-3">
            <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
              Hospede por conta própria (ou não!)
            </h2>
            <p className="max-w-xl text-base leading-normal text-fg-2">
              O Ace já funciona na hora quando você adiciona no seu servidor. Se
              preferir rodar sua própria cópia com Node, Bun e suas contas da
              Cloudflare Workers AI, o código é aberto sob licença AGPL-3.0.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Button
              variant="outline"
              render={<a href={routeHref("docs", "inicio")} />}
              nativeButton={false}
            >
              Como rodar localmente
            </Button>
            <Button
              variant="ghost"
              render={
                <a href={ACE_META.repoUrl} target="_blank" rel="noreferrer" />
              }
              nativeButton={false}
            >
              Ver no GitHub
            </Button>
          </div>
        </div>
      </section>

      <section>
        <Card variant="glow" className="p-8 text-center sm:p-14">
          <CardHeader className="items-center gap-5">
            <div className="flex items-center justify-center gap-3">
              {ACE_MOODS.map((item) => (
                <img
                  key={item.id}
                  src={item.src}
                  alt=""
                  width={44}
                  height={44}
                  className="size-10 shrink-0 sm:size-11"
                />
              ))}
            </div>
            <CardTitle className="text-xl sm:text-2xl">
              Boas-vindas ao cantinho do Ace
            </CardTitle>
          </CardHeader>

          <CardContent className="mx-auto max-w-md text-base">
            Adicione no seu servidor do Fluxer agora e mande um{" "}
            <span className="font-mono">a.ajuda</span> para começar.
          </CardContent>

          <CardFooter className="justify-center gap-3">
            <Button
              variant="solid"
              size="lg"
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
              variant="ghost"
              size="lg"
              render={<a href={routeHref("docs", "inicio")} />}
              nativeButton={false}
            >
              Abrir documentação
            </Button>
          </CardFooter>
        </Card>
      </section>
    </main>
  );
}
