import { useState, type ReactNode } from "react";
import { ToolCall } from "@/components/lime/ai/tool-call";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/lime/ui/accordion";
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

type MemberEntry = {
  readonly id: string;
  readonly name: string;
  readonly avatar: string;
  readonly role: "bot" | "mod" | "member";
};

type ChannelTurn = {
  readonly id: string;
  readonly author: string;
  readonly avatar: string;
  readonly time: string;
  readonly userContent: ReactNode;
  readonly toolStep?: { readonly label: string; readonly detail: string };
  readonly botTime: string;
  readonly botContent: ReactNode;
};

type ChannelScene = {
  readonly id: string;
  readonly channel: string;
  readonly topic: string;
  readonly face: string;
  readonly turns: readonly ChannelTurn[];
};

type AgentPromptCard = {
  readonly id: string;
  readonly title: string;
  readonly prompt: ReactNode;
  readonly result: string;
};

type FaqItem = {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
};

function Mention({ children }: { readonly children: ReactNode }) {
  return (
    <span className="inline-block rounded-sm bg-accent-wash px-1.5 py-0.5 font-medium text-accent-line">
      {children}
    </span>
  );
}

const HERO_BACK_FACES: readonly { readonly src: string; readonly alt: string }[] = [
  { src: "./assets/expressions/ace-02-feliz.png", alt: "Ace feliz" },
  { src: "./assets/expressions/ace-03-piscada.png", alt: "Ace piscando" },
  { src: "./assets/expressions/ace-09-empolgado.png", alt: "Ace empolgado" },
  { src: "./assets/expressions/ace-04-sonolento.png", alt: "Ace sonolento" },
];

const SERVER_MEMBERS: readonly MemberEntry[] = [
  {
    id: "marina",
    name: "Marina",
    avatar: "./assets/avatars/marina.png",
    role: "mod",
  },
  {
    id: "rafael",
    name: "Rafael",
    avatar: "./assets/avatars/rafael.png",
    role: "mod",
  },
  {
    id: "lucas",
    name: "Lucas",
    avatar: "./assets/avatars/lucas.png",
    role: "member",
  },
  {
    id: "bia",
    name: "Bia",
    avatar: "./assets/avatars/bia.png",
    role: "member",
  },
  {
    id: "kaio",
    name: "Kaio",
    avatar: "./assets/avatars/kaio.png",
    role: "member",
  },
  {
    id: "nina",
    name: "Nina",
    avatar: "./assets/avatars/nina.png",
    role: "member",
  },
];

const CHART_BARS: readonly {
  readonly label: string;
  readonly pct: string;
  readonly widthClass: string;
  readonly highlight?: boolean;
}[] = [
  { label: "Hollow Knight", pct: "48%", widthClass: "w-4/5", highlight: true },
  { label: "Celeste", pct: "31%", widthClass: "w-3/5" },
  { label: "Hades", pct: "21%", widthClass: "w-2/5" },
];

const HERO_PILLARS: readonly {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly face: string;
}[] = [
  {
    id: "chat",
    title: "Conversa natural no chat",
    description:
      "Mencione @Ace, responda uma mensagem ou mande DM para pesquisar, tirar dúvidas e gerar gráficos.",
    face: "./assets/expressions/ace-02-feliz.png",
  },
  {
    id: "mod",
    title: "Moderação em segundos",
    description:
      "Silencie membros, tranque canais, limpe mensagens em lote e registre o motivo direto no chat.",
    face: "./assets/expressions/ace-03-piscada.png",
  },
  {
    id: "community",
    title: "Feito para comunidades",
    description:
      "Prefixo próprio por servidor, cargos automáticos para novos membros e backup completo de emojis.",
    face: "./assets/expressions/ace-09-empolgado.png",
  },
];

const CHANNEL_SCENES: readonly ChannelScene[] = [
  {
    id: "papo-ia",
    channel: "#papo-ia",
    topic: "converse, tire dúvidas ou peça imagens direto no chat",
    face: "./assets/expressions/ace-01-normal.png",
    turns: [
      {
        id: "t1",
        author: "Marina",
        avatar: "./assets/avatars/marina.png",
        time: "19:42",
        userContent: (
          <>
            <Mention>@Ace</Mention> faz um gráfico comparando os jogos mais
            votados da semana
          </>
        ),
        toolStep: {
          label: "Desenhou o gráfico em imagem",
          detail: "Pronto no chat",
        },
        botTime: "19:42",
        botContent: (
          <div className="flex flex-col gap-3">
            <span>
              pronto, mandei o gráfico aqui! Hollow Knight liderou a votação com
              folga nesta semana.
            </span>
            <div className="flex flex-col gap-2.5 rounded-panel border border-line bg-surface p-4">
              <span className="text-xs font-semibold text-fg">
                Mais votados da semana
              </span>
              {CHART_BARS.map((bar) => (
                <div key={bar.label} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs text-fg-2">
                    <span>{bar.label}</span>
                    <span className="font-mono">{bar.pct}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-control bg-surface-2">
                    <div
                      className={
                        bar.highlight
                          ? `h-full rounded-control bg-ink ${bar.widthClass}`
                          : `h-full rounded-control bg-line-strong ${bar.widthClass}`
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ),
      },
      {
        id: "t2",
        author: "Lucas",
        avatar: "./assets/avatars/lucas.png",
        time: "19:43",
        userContent: (
          <>
            <Mention>@Ace</Mention> consegue incluir Stardew Valley no próximo?
          </>
        ),
        botTime: "19:43",
        botContent:
          "claro, só mandar os votos atualizados que eu gero a nova imagem na hora.",
      },
    ],
  },
  {
    id: "geral",
    channel: "#geral",
    topic: "clima, cotações, placares e pesquisas com fontes",
    face: "./assets/expressions/ace-02-feliz.png",
    turns: [
      {
        id: "g1",
        author: "Bia",
        avatar: "./assets/avatars/bia.png",
        time: "18:15",
        userContent: (
          <>
            <Mention>@Ace</Mention> quanto tá o dólar hoje e vai chover em São
            Paulo?
          </>
        ),
        toolStep: {
          label: "Buscou cotação e previsão do tempo",
          detail: "Com fontes",
        },
        botTime: "18:15",
        botContent:
          "trouxe os dois pra você: dólar atualizado agora e previsão de chuva leve no fim da tarde em SP, com os links de referência logo abaixo.",
      },
      {
        id: "g2",
        author: "Kaio",
        avatar: "./assets/avatars/kaio.png",
        time: "18:16",
        userContent: "e em Curitiba, como tá?",
        botTime: "18:16",
        botContent:
          "em Curitiba faz 19°C com céu parcialmente nublado, máxima de 23°C e chance baixa de chuva até a noite.",
      },
    ],
  },
  {
    id: "moderacao",
    channel: "#moderação",
    topic: "mantenha o servidor tranquilo em segundos",
    face: "./assets/expressions/ace-03-piscada.png",
    turns: [
      {
        id: "m1",
        author: "Rafael",
        avatar: "./assets/avatars/rafael.png",
        time: "20:04",
        userContent: (
          <>
            a.timeout <Mention>@fulano</Mention> 10m flood no chat
          </>
        ),
        botTime: "20:04",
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
        id: "m2",
        author: "Marina",
        avatar: "./assets/avatars/marina.png",
        time: "20:05",
        userContent: "a.clear 15",
        botTime: "20:05",
        botContent: (
          <span>
            Eu apaguei <strong className="font-semibold">15 mensagens</strong>{" "}
            deste canal!
          </span>
        ),
      },
    ],
  },
  {
    id: "midias",
    channel: "#mídias",
    topic: "baixe avatares, emojis e figurinhas do servidor",
    face: "./assets/expressions/ace-13-encantado.png",
    turns: [
      {
        id: "d1",
        author: "Nina",
        avatar: "./assets/avatars/nina.png",
        time: "21:10",
        userContent: "a.emojidump",
        botTime: "21:10",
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
      {
        id: "d2",
        author: "Lucas",
        avatar: "./assets/avatars/lucas.png",
        time: "21:11",
        userContent: "a.stickerdump",
        botTime: "21:11",
        botContent: (
          <span>
            Empacotei <strong className="font-semibold">18</strong> stickers em{" "}
            <code className="rounded-sm bg-surface-2 px-1.5 py-0.5 text-sm">
              stickers-servidor.zip
            </code>
            !
          </span>
        ),
      },
    ],
  },
];

const AGENT_PROMPT_CARDS: readonly AgentPromptCard[] = [
  {
    id: "charts",
    title: "Gráficos e diagramas",
    prompt: (
      <>
        <Mention>@Ace</Mention> faz um gráfico de barras com os votos da enquete
      </>
    ),
    result: "Gera a imagem pronta e envia direto no canal.",
  },
  {
    id: "weather",
    title: "Clima na hora",
    prompt: (
      <>
        <Mention>@Ace</Mention> vai chover em Curitiba hoje à noite?
      </>
    ),
    result: "Traz temperatura atual, máxima e chance de chuva.",
  },
  {
    id: "live",
    title: "Cotações e placares",
    prompt: (
      <>
        <Mention>@Ace</Mention> quanto está o dólar e qual o placar do jogo?
      </>
    ),
    result: "Consulta valores e resultados atualizados com fonte.",
  },
  {
    id: "search",
    title: "Pesquisa com fontes",
    prompt: (
      <>
        <Mention>@Ace</Mention> resume as novidades da última atualização
      </>
    ),
    result: "Responde direto ao ponto e deixa os links de referência.",
  },
];

const HOME_FAQS: readonly FaqItem[] = [
  {
    id: "free",
    question: "O Ace é gratuito?",
    answer:
      "Sim. Você pode adicionar o Ace no seu servidor gratuitamente e também baixar o código aberto no GitHub se preferir hospedar por conta própria.",
  },
  {
    id: "ai-setup",
    question: "Preciso configurar alguma coisa para conversar com o Ace?",
    answer:
      "Não. Assim que ele entra no servidor, qualquer pessoa pode mencionar @Ace, responder uma mensagem dele ou enviar uma mensagem direta.",
  },
  {
    id: "prefix",
    question: "Posso trocar o prefixo padrão dos comandos?",
    answer:
      "Pode sim. O padrão é a., mas quem gerencia o servidor pode mudar para qualquer outro prefixo usando a.setprefix.",
  },
  {
    id: "dm",
    question: "Ele funciona fora do servidor, em mensagem direta?",
    answer:
      "Sim. Você pode conversar com o Ace no privado e usar comandos de consulta como ajuda, ping, avatar e banner direto pela DM.",
  },
  {
    id: "open-source",
    question: "Posso ver como o projeto funciona ou contribuir?",
    answer:
      "Todo o código do Ace está aberto no GitHub. Você pode explorar, sugerir melhorias ou rodar sua própria versão seguindo a documentação.",
  },
];

export function HomePage() {
  const [channelId, setChannelId] = useState("papo-ia");

  const scene =
    CHANNEL_SCENES.find((item) => item.id === channelId) ?? CHANNEL_SCENES[0]!;
  const latestRelease = CHANGELOG_RELEASES[0]!;
  const mods = SERVER_MEMBERS.filter((m) => m.role === "mod");
  const members = SERVER_MEMBERS.filter((m) => m.role === "member");

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-20 px-4 py-10 sm:gap-28 sm:px-6 sm:py-16">
      <section className="flex flex-col gap-12 sm:gap-14">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 pt-2 text-center sm:pt-6">
          <div className="flex flex-wrap items-center justify-center gap-6 sm:flex-nowrap sm:gap-8">
            <div className="flex items-center -space-x-5 sm:-space-x-6">
              {HERO_BACK_FACES.map((face) => (
                <img
                  key={face.src}
                  src={face.src}
                  alt={face.alt}
                  width={80}
                  height={80}
                  className="size-15 shrink-0 sm:size-19"
                />
              ))}
            </div>

            <img
              src="./assets/expressions/ace-principal-animado.png"
              alt="Ace animado"
              width={96}
              height={96}
              className="size-18 shrink-0 sm:size-24"
            />
          </div>

          <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
            Oi, eu sou o Ace. Um bot leve e expressivo para o seu servidor no
            Fluxer.
          </h1>

          <p className="max-w-2xl text-base leading-normal text-fg-2 sm:text-lg">
            Cuido da moderação, entrego cargos automáticos, organizo emojis e
            converso com sua comunidade sempre que alguém chama{" "}
            <Mention>@Ace</Mention>.
          </p>

          <div className="flex w-full flex-col items-stretch justify-center gap-3 pt-1 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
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

        <div className="grid grid-cols-1 overflow-hidden rounded-sheet border border-line bg-surface md:grid-cols-12">
          <div className="flex flex-col border-b border-line md:col-span-3 md:border-e md:border-b-0">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3.5">
              <img
                src="./assets/expressions/ace-01-normal.png"
                alt=""
                width={24}
                height={24}
                className="size-6 shrink-0"
              />
              <span className="truncate text-sm font-semibold text-fg">
                Comunidade Fluxer
              </span>
            </div>

            <div className="flex flex-1 flex-col gap-2 p-3 sm:p-4">
              <span className="px-2 text-xs font-medium text-fg-3">
                Canais de texto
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

            <div className="hidden items-center gap-2.5 border-t border-line bg-surface-2 px-4 py-3 md:flex">
              <img
                src="./assets/avatars/marina.png"
                alt="Marina"
                width={26}
                height={26}
                className="size-6.5 shrink-0"
              />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-xs font-semibold text-fg">
                  Marina
                </span>
                <span className="truncate text-xs text-fg-3">Online</span>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col justify-between bg-page md:col-span-9 lg:col-span-6">
            <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
              <span className="font-mono text-sm font-semibold text-fg">
                {scene.channel}
              </span>
              <span className="truncate text-xs text-fg-3">{scene.topic}</span>
            </div>

            <div className="flex flex-1 flex-col gap-6 p-5 sm:p-6">
              {scene.turns.map((turn) => (
                <div key={turn.id} className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <img
                      src={turn.avatar}
                      alt={turn.author}
                      width={32}
                      height={32}
                      className="size-8 shrink-0"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold text-fg">
                          {turn.author}
                        </span>
                        <span className="text-xs text-fg-3">{turn.time}</span>
                      </div>
                      <div className="text-sm leading-normal text-fg">
                        {turn.userContent}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <img
                      src={scene.face}
                      alt="Ace"
                      width={32}
                      height={32}
                      className="size-8 shrink-0"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-fg">
                          Ace
                        </span>
                        <Badge variant="accent">Bot</Badge>
                        <span className="text-xs text-fg-3">
                          {turn.botTime}
                        </span>
                      </div>

                      {turn.toolStep && (
                        <div aria-live="polite">
                          <ToolCall
                            status="done"
                            label={turn.toolStep.label}
                            detail={turn.toolStep.detail}
                          />
                        </div>
                      )}

                      <div className="text-sm leading-normal text-fg">
                        {turn.botContent}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 pb-5">
              <div
                aria-hidden="true"
                className="rounded-field border border-line bg-surface px-4 py-2.5 text-sm text-fg-3"
              >
                Conversar em {scene.channel}...
              </div>
            </div>
          </div>

          <div className="hidden flex-col gap-5 border-s border-line bg-surface p-4 lg:col-span-3 lg:flex">
            <div className="flex flex-col gap-2">
              <span className="px-2 text-xs font-medium text-fg-3">
                Bots, 1
              </span>
              <div className="flex items-center justify-between gap-2 rounded-md px-2 py-1">
                <div className="flex min-w-0 items-center gap-2.5">
                  <img
                    src={scene.face}
                    alt=""
                    width={28}
                    height={28}
                    className="size-7 shrink-0"
                  />
                  <span className="truncate text-sm font-medium text-fg">
                    Ace
                  </span>
                </div>
                <Badge variant="accent">Bot</Badge>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="px-2 text-xs font-medium text-fg-3">
                Moderação, {mods.length}
              </span>
              {mods.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-2.5 rounded-md px-2 py-1"
                >
                  <img
                    src={member.avatar}
                    alt={member.name}
                    width={28}
                    height={28}
                    className="size-7 shrink-0"
                  />
                  <span className="truncate text-sm text-fg">
                    {member.name}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              <span className="px-2 text-xs font-medium text-fg-3">
                Membros, {members.length}
              </span>
              {members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-2.5 rounded-md px-2 py-1"
                >
                  <img
                    src={member.avatar}
                    alt={member.name}
                    width={28}
                    height={28}
                    className="size-7 shrink-0"
                  />
                  <span className="truncate text-sm text-fg-2">
                    {member.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          {HERO_PILLARS.map((item) => (
            <div
              key={item.id}
              className="flex min-w-0 flex-col items-start gap-3 rounded-panel bg-surface p-5 sm:p-6"
            >
              <img
                src={item.face}
                alt=""
                width={40}
                height={40}
                className="size-10 shrink-0"
              />
              <h2 className="text-base leading-snug font-semibold text-fg">
                {item.title}
              </h2>
              <p className="text-sm leading-normal text-fg-2">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Chame no chat quando precisar
          </h2>
          <p className="max-w-prose text-base leading-normal text-fg-2">
            Quando você menciona <Mention>@Ace</Mention>, responde uma mensagem
            dele ou manda uma DM, ele conversa no ritmo do seu servidor:
            pesquisa na internet com fontes, checa o clima, acompanha placares e
            cria gráficos em imagem.
          </p>
          <p className="max-w-prose text-base leading-normal text-fg-2">
            Se só mandar <Mention>@Ace</Mention> sem texto, ele te lembra o
            prefixo do servidor e como abrir a ajuda.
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

        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
          {AGENT_PROMPT_CARDS.map((card) => (
            <Card key={card.id} variant="surface" className="gap-3 p-5">
              <CardTitle className="text-base">{card.title}</CardTitle>
              <p className="rounded-field bg-page px-3 py-2 text-xs leading-normal text-fg">
                {card.prompt}
              </p>
              <p className="text-sm leading-normal text-fg-2">{card.result}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex min-w-0 flex-col gap-3 rounded-sheet border border-line bg-surface p-5 sm:p-6 lg:col-span-6">
          <div className="flex flex-col gap-1.5 rounded-panel bg-page p-4">
            <span className="font-mono text-xs text-fg-3">
              a.timeout <Mention>@fulano</Mention> 10m flood no chat
            </span>
            <p className="text-sm text-fg">
              <strong className="font-semibold">fulano</strong> foi{" "}
              <strong className="font-semibold">silenciado</strong> por{" "}
              <strong className="font-semibold">10m</strong>.
            </p>
            <span className="text-xs text-fg-3">
              ╰ Motivo: flood no chat | ID: 1284901234567890
            </span>
          </div>

          <div className="flex flex-col gap-1.5 rounded-panel bg-page p-4">
            <span className="font-mono text-xs text-fg-3">
              a.lock <Mention>#geral</Mention> manutenção
            </span>
            <p className="text-sm text-fg">
              Canal #geral <strong className="font-semibold">trancado</strong>!
              Ninguém mais consegue enviar mensagens lá por enquanto.
            </p>
            <span className="text-xs text-fg-3">╰ Motivo: manutenção</span>
          </div>

          <div className="flex flex-col gap-1.5 rounded-panel bg-page p-4">
            <span className="font-mono text-xs text-fg-3">a.clear 25</span>
            <p className="text-sm text-fg">
              Eu apaguei <strong className="font-semibold">25 mensagens</strong>{" "}
              deste canal!
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Moderação direta, sem perder tempo
          </h2>
          <p className="max-w-prose text-base leading-normal text-fg-2">
            Quando o chat esquenta, ninguém quer caçar botão em painel. Com
            comandos curtos você silencia, tranca canais, limpa mensagens em
            lote e registra o motivo na hora.
          </p>

          <List variant="grouped">
            <ListItem
              title="Punições com motivo salvo"
              description="Expulse, bana, silencie ou faça softban com resposta clara no canal"
              href={routeHref("docs", "moderacao")}
            />
            <ListItem
              title="Controle rápido de canais"
              description="Tranque e destranque canais ou apague até 99 mensagens de uma vez"
              href={routeHref("commands")}
            />
          </List>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card variant="outline" className="justify-between gap-6 p-6 sm:p-8">
          <CardTitle className="text-xl">Do jeito do seu servidor</CardTitle>
          <List className="-mx-4">
            <ListItem
              title="Prefixo por servidor"
              description="Troque o padrão a. para qualquer prefixo com a.setprefix"
              href={routeHref("docs", "prefixo-autorole")}
            />
            <ListItem
              title="Cargos automáticos"
              description="Entregue cargos separados para novos membros e bots com a.autorole"
              href={routeHref("docs", "prefixo-autorole")}
            />
            <ListItem
              title="Informações na hora"
              description="Consulte perfil de membros e resumo do servidor com a.userinfo e a.guildinfo"
              href={routeHref("commands")}
            />
          </List>
        </Card>

        <Card variant="outline" className="justify-between gap-6 p-6 sm:p-8">
          <CardTitle className="text-xl">
            Avatares, emojis e figurinhas
          </CardTitle>
          <List className="-mx-4">
            <ListItem
              title="Avatares e banners"
              description="Abra avatares, ícones e banners de usuários ou do servidor em alta qualidade"
              href={routeHref("commands")}
            />
            <ListItem
              title="Pacotes zip completos"
              description="Baixe todos os emojis ou figurinhas de uma só vez com a.emojidump e a.stickerdump"
              href={routeHref("commands")}
            />
            <ListItem
              title="Lista rápida de emojis"
              description="Navegue por páginas ou gere a lista pronta para copiar com a.emojilist e a.iddrop"
              href={routeHref("commands")}
            />
          </List>
        </Card>
      </section>

      <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <h2 className="text-balance text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Perguntas frequentes
          </h2>
        </div>

        <div className="lg:col-span-7">
          <Accordion>
            {HOME_FAQS.map((faq) => (
              <AccordionItem key={faq.id} value={faq.id}>
                <AccordionTrigger>{faq.question}</AccordionTrigger>
                <AccordionContent>{faq.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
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
