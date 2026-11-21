import { useState } from "react";
import { Message } from "@/components/lime/ai/message";
import { ToolCall } from "@/components/lime/ai/tool-call";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { Chip } from "@/components/lime/ui/chip";
import { CopyButton } from "@/components/lime/ui/copy-button";
import { List, ListItem } from "@/components/lime/ui/list";
import { ACE_COMMANDS, ACE_META } from "@/data/ace";
import { routeHref } from "@/lib/router";

type HeroReaction = {
  readonly id: string;
  readonly command: string;
  readonly face: string;
  readonly faceAlt: string;
  readonly reply: string;
};

type ChannelScene = {
  readonly id: string;
  readonly channel: string;
  readonly topic: string;
  readonly face: string;
  readonly userText: string;
  readonly toolStep?: { readonly label: string; readonly detail: string };
  readonly botText: string;
  readonly copyValue: string;
};

type MoodItem = {
  readonly id: string;
  readonly name: string;
  readonly src: string;
  readonly voice: string;
};

const HERO_REACTIONS: readonly HeroReaction[] = [
  {
    id: "ping",
    command: "a.ping",
    face: "./assets/expressions/ace-02-feliz.png",
    faceAlt: "Ace sorrindo",
    reply: "pong! acordado e pronto no seu servidor.",
  },
  {
    id: "ia",
    command: "@Ace gráfico",
    face: "./assets/expressions/ace-09-empolgado.png",
    faceAlt: "Ace empolgado",
    reply: "pode mandar os números que eu desenho o PNG direto no chat.",
  },
  {
    id: "prefix",
    command: "a.setprefix !",
    face: "./assets/expressions/ace-03-piscada.png",
    faceAlt: "Ace piscando",
    reply: "feito. agora respondo por ! neste servidor.",
  },
  {
    id: "zip",
    command: "a.emojidump",
    face: "./assets/expressions/ace-13-encantado.png",
    faceAlt: "Ace encantado",
    reply: "empacotei todos os emojis do servidor em um zip.",
  },
  {
    id: "clima",
    command: "@Ace clima",
    face: "./assets/expressions/ace-12-pensativo.png",
    faceAlt: "Ace pensativo",
    reply: "consulto previsão na hora via Open-Meteo e já trago o resumo.",
  },
];

const CHANNEL_SCENES: readonly ChannelScene[] = [
  {
    id: "ia-canary",
    channel: "#ia-canary",
    topic: "mencione @Ace ou responda uma mensagem dele",
    face: "./assets/expressions/ace-09-empolgado.png",
    userText: "@Ace compara a latência do Clef, Gemma e GLM em um gráfico",
    toolStep: {
      label: "Gerou gráfico de barras em PNG com render_canvas",
      detail: "840x480 px",
    },
    botText:
      "pronto, anexei o PNG aqui. o clef classifica o pedido primeiro, o gemma pega turnos curtos e o glm executa as ferramentas em paralelo.",
    copyValue: "@Ace faz um gráfico de barras com esses dados",
  },
  {
    id: "geral",
    channel: "#geral",
    topic: "pesquisa web com fontes, clima, bolsa e placares",
    face: "./assets/expressions/ace-12-pensativo.png",
    userText: "@Ace quanto está o dólar hoje e como está o tempo em SP?",
    toolStep: {
      label: "Consultou market_quote e weather em paralelo",
      detail: "AwesomeAPI + Open-Meteo",
    },
    botText:
      "trouxe os dois no mesmo turno com a fonte no rodapé: cotação atualizada do dólar comercial e previsão completa para São Paulo.",
    copyValue: "@Ace quanto está o dólar hoje?",
  },
  {
    id: "moderacao",
    channel: "#moderação",
    topic: "comandos curtos com checagem de hierarquia",
    face: "./assets/expressions/ace-03-piscada.png",
    userText: "a.timeout @fulano 10m flood no chat",
    botText:
      "silenciado por 10m. motivo salvo no registro e permissões verificadas antes de agir.",
    copyValue: "a.timeout @usuario 10m flood",
  },
  {
    id: "midias",
    channel: "#mídias",
    topic: "avatares, banners e pacotes zip de emojis e stickers",
    face: "./assets/expressions/ace-13-encantado.png",
    userText: "a.stickerdump",
    botText:
      "feito. todos os stickers do servidor foram empacotados em um único arquivo zip.",
    copyValue: "a.stickerdump",
  },
];

const ACE_MOODS: readonly MoodItem[] = [
  {
    id: "feliz",
    name: "Feliz",
    src: "./assets/expressions/ace-02-feliz.png",
    voice: "heey! manda um a.ajuda pra ver tudo que eu faço.",
  },
  {
    id: "piscada",
    name: "Piscada",
    src: "./assets/expressions/ace-03-piscada.png",
    voice: "trancado. canal seguro até você mandar a.unlock.",
  },
  {
    id: "empolgado",
    name: "Empolgado",
    src: "./assets/expressions/ace-09-empolgado.png",
    voice: "gráfico, diagrama ou função matemática em PNG? só pedir.",
  },
  {
    id: "encantado",
    name: "Encantado",
    src: "./assets/expressions/ace-13-encantado.png",
    voice: "avatar e banner sempre na resolução máxima do servidor.",
  },
  {
    id: "pensativo",
    name: "Pensativo",
    src: "./assets/expressions/ace-12-pensativo.png",
    voice: "deixa eu conferir a fonte antes de te responder.",
  },
  {
    id: "surpreso",
    name: "Surpreso",
    src: "./assets/expressions/ace-05-surpreso.png",
    voice: "a.clear apaga até 99 mensagens de uma vez só.",
  },
  {
    id: "sonolento",
    name: "Sonolento",
    src: "./assets/expressions/ace-04-sonolento.png",
    voice: "a.uptime mostra há quanto tempo eu estou acordado.",
  },
];

export function HomePage() {
  const [reactionId, setReactionId] = useState("ping");
  const [channelId, setChannelId] = useState("ia-canary");
  const [moodId, setMoodId] = useState("feliz");

  const reaction =
    HERO_REACTIONS.find((item) => item.id === reactionId) ?? HERO_REACTIONS[0]!;
  const scene =
    CHANNEL_SCENES.find((item) => item.id === channelId) ?? CHANNEL_SCENES[0]!;
  const mood = ACE_MOODS.find((item) => item.id === moodId) ?? ACE_MOODS[0]!;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-24 px-4 py-10 sm:gap-32 sm:px-6 sm:py-16">
      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="flex flex-col items-center gap-6 rounded-sheet bg-accent-wash p-8 text-center sm:p-12 lg:col-span-6">
          <img
            src={reaction.face}
            alt={reaction.faceAlt}
            width={144}
            height={144}
            className="size-32 shrink-0 sm:size-36"
          />

          <div className="w-full max-w-md rounded-panel bg-page px-5 py-4 text-start shadow-card">
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="font-mono text-xs font-medium text-fg-3">
                {reaction.command}
              </span>
              <span className="text-xs font-medium text-fg-3">Ace</span>
            </div>
            <p className="text-base leading-normal text-fg">{reaction.reply}</p>
          </div>

          <div
            role="group"
            aria-label="Testar reações rápidas do Ace"
            className="flex flex-wrap items-center justify-center gap-2"
          >
            {HERO_REACTIONS.map((item) => (
              <Chip
                key={item.id}
                pressed={item.id === reaction.id}
                onPressedChange={() => setReactionId(item.id)}
              >
                {item.command}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex flex-col items-start gap-6 lg:col-span-6">
          <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
            Oi, eu sou o Ace. Um bot leve e expressivo para o seu servidor no
            Fluxer.
          </h1>

          <p className="max-w-prose text-base leading-normal text-fg-2">
            Cuido da moderação, entrego cargos automáticos, empacoto emojis e
            converso com sua comunidade quando você menciona{" "}
            <span className="font-mono">@Ace</span>.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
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
              Ver os {ACE_COMMANDS.length} comandos
            </Button>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Dentro de um servidor do Fluxer
          </h2>
          <Button
            variant="ghost"
            size="sm"
            render={<a href={routeHref("agent")} />}
            nativeButton={false}
          >
            Detalhes do agente IA
          </Button>
        </div>

        <div className="grid grid-cols-1 overflow-hidden rounded-sheet border border-line bg-surface md:grid-cols-12">
          <div className="flex flex-col gap-1 border-b border-line p-4 md:col-span-4 md:border-e md:border-b-0 md:p-5">
            <span className="px-3 pb-2 text-xs font-medium text-fg-3">
              Canais do servidor
            </span>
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

          <div className="flex flex-col gap-5 bg-page p-5 sm:p-8 md:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={scene.face}
                  alt=""
                  width={36}
                  height={36}
                  className="size-9 shrink-0"
                />
                <div className="flex flex-col">
                  <span className="font-mono text-sm font-semibold text-fg">
                    {scene.channel}
                  </span>
                  <span className="text-xs text-fg-2">{scene.topic}</span>
                </div>
              </div>

              <CopyButton
                value={scene.copyValue}
                label={`Copiar comando de ${scene.channel}`}
                size="icon-sm"
              />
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

              <Message name="Ace">{scene.botText}</Message>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Sem menu travado. Só chamar no chat.
          </h2>
          <p className="max-w-prose text-base leading-normal text-fg-2">
            Quando você menciona <span className="font-mono">@Ace</span>,
            responde uma mensagem dele ou envia DM, o agente escolhe o modelo
            certo pro tamanho da pergunta e chama ferramentas de busca web,
            clima, bolsa, esportes, cálculo e canvas em PNG.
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
              Ver como o agente funciona
            </Button>
            <Button
              variant="ghost"
              render={<a href={routeHref("docs", "agente-ia")} />}
              nativeButton={false}
            >
              Ler documentação da IA
            </Button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <List variant="grouped">
            <ListItem
              title="Moderação com hierarquia"
              description="kick, ban, softban, unban, timeout, lock, unlock, clear e purge"
              href={routeHref("docs", "moderacao")}
            />
            <ListItem
              title="Prefixo e cargos automáticos"
              description="a.setprefix por servidor e a.autorole para pessoas e bots"
              href={routeHref("docs", "prefixo-autorole")}
            />
            <ListItem
              title="Avatares, emojis e stickers"
              description="Resolução máxima e pacotes zip com emojidump e stickerdump"
              href={routeHref("commands")}
            />
            <ListItem
              title="Auto-hospedagem aberta"
              description="Rode sua própria instância com Node, Bun e Workers AI"
              href={routeHref("docs", "inicio")}
            />
          </List>
        </div>
      </section>

      <section className="flex flex-col items-center gap-6 rounded-sheet bg-surface px-6 py-12 text-center sm:px-12 sm:py-16">
        <img
          src={mood.src}
          alt={`Ace ${mood.name.toLowerCase()}`}
          width={112}
          height={112}
          className="size-28 shrink-0"
        />

        <div className="flex flex-col items-center gap-2">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Toda a personalidade nos olhos
          </h2>
          <p className="max-w-md text-base leading-normal text-fg-2">
            {mood.voice}
          </p>
        </div>

        <div
          role="group"
          aria-label="Escolher expressão do Ace"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          {ACE_MOODS.map((item) => (
            <Chip
              key={item.id}
              pressed={item.id === mood.id}
              onPressedChange={() => setMoodId(item.id)}
            >
              {item.name}
            </Chip>
          ))}
        </div>

        <Button
          variant="ghost"
          size="sm"
          render={<a href={routeHref("docs", "marca")} />}
          nativeButton={false}
        >
          Ver manual de marca
        </Button>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card variant="glow" className="h-full justify-between p-8 sm:p-10">
            <CardHeader>
              <CardTitle className="text-xl sm:text-2xl">
                Coloque o Ace no seu servidor
              </CardTitle>
            </CardHeader>
            <CardContent className="max-w-md text-base">
              Adicione no Fluxer em um clique e mande{" "}
              <span className="font-mono">a.ajuda</span> no canal.
            </CardContent>
            <CardFooter className="flex flex-wrap items-center gap-3">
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
                render={<a href={routeHref("commands")} />}
                nativeButton={false}
              >
                Lista de comandos
              </Button>
            </CardFooter>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card variant="outline" className="h-full justify-between p-8 sm:p-10">
            <CardHeader>
              <CardTitle className="text-xl">
                Hospede por conta própria (ou não!)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-normal text-fg-2">
              Prefere rodar o Ace na sua máquina com suas contas Cloudflare
              Workers AI? Todo o código está aberto em {ACE_META.licenseName}.
            </CardContent>
            <CardFooter className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                render={<a href={routeHref("docs", "inicio")} />}
                nativeButton={false}
              >
                Guia de instalação
              </Button>
              <Button
                variant="ghost"
                render={
                  <a href={ACE_META.repoUrl} target="_blank" rel="noreferrer" />
                }
                nativeButton={false}
              >
                Abrir GitHub
              </Button>
            </CardFooter>
          </Card>
        </div>
      </section>
    </main>
  );
}
