import { useState } from "react";
import { AgentPreview } from "@/components/agent-preview";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/lime/ui/accordion";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { ACE_META } from "@/data/ace";
import { LANDING_FAQ } from "@/data/docs";
import { routeHref } from "@/lib/router";

type AceMood = {
  readonly id: string;
  readonly label: string;
  readonly src: string;
  readonly line: string;
};

const ACE_MOODS: readonly AceMood[] = [
  {
    id: "feliz",
    label: "Feliz",
    src: "./assets/expressions/ace-02-feliz.png",
    line: "heey! me chama com a.ajuda ou menciona @Ace.",
  },
  {
    id: "piscada",
    label: "Piscada",
    src: "./assets/expressions/ace-03-piscada.png",
    line: "não gostou do a.? troca o prefixo com a.setprefix.",
  },
  {
    id: "empolgado",
    label: "Empolgado",
    src: "./assets/expressions/ace-09-empolgado.png",
    line: "posso pesquisar na web e desenhar gráfico em PNG no chat.",
  },
  {
    id: "encantado",
    label: "Encantado",
    src: "./assets/expressions/ace-13-encantado.png",
    line: "manda um a.emojidump que eu empacoto tudo em zip.",
  },
  {
    id: "pensativo",
    label: "Pensativo",
    src: "./assets/expressions/ace-12-pensativo.png",
    line: "clima, dólar, placar de jogo ou limpar o chat. só pedir.",
  },
];

const HOME_FAQ = LANDING_FAQ.slice(0, 3);

export function HomePage() {
  const [moodIndex, setMoodIndex] = useState(0);
  const mood = ACE_MOODS[moodIndex]!;

  const nextMood = () => {
    setMoodIndex((prev) => (prev + 1) % ACE_MOODS.length);
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-20 px-4 py-12 sm:px-6 sm:py-20">
      <section className="mx-auto flex max-w-2xl flex-col items-center gap-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <img
            src={mood.src}
            alt={`Ace com expressão ${mood.label.toLowerCase()}`}
            width={112}
            height={112}
            className="size-28 shrink-0"
          />

          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-panel bg-surface px-4 py-2 text-sm text-fg-2">
              {mood.line}
            </span>
            <Button variant="ghost" size="sm" onClick={nextMood}>
              Cutucar o Ace
            </Button>
          </div>
        </div>

        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
          Oi, eu sou o Ace. Seu bot favorito no Fluxer.
        </h1>

        <p className="max-w-prose text-base leading-normal text-fg-2">
          Moderação sem drama, utilidades de servidor e um agente de IA pronto
          para conversar, pesquisar e gerar imagens direto no chat.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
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
            Ver comandos
          </Button>

          <Button
            variant="ghost"
            size="lg"
            render={<a href={routeHref("docs", "inicio")} />}
            nativeButton={false}
          >
            Ler docs
          </Button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <Card>
          <CardHeader className="gap-3">
            <img
              src="./assets/expressions/ace-03-piscada.png"
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0"
            />
            <CardTitle>Moderação leve</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-normal text-fg-2">
            <p>
              Kick, ban, timeout, trancar canais e limpar mensagens com
              respostas curtas e checagem de permissões.
            </p>
          </CardContent>
          <CardFooter>
            <Button
              variant="ghost"
              size="sm"
              render={<a href={routeHref("docs", "moderacao")} />}
              nativeButton={false}
            >
              Guia de moderação
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader className="gap-3">
            <img
              src="./assets/expressions/ace-13-encantado.png"
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0"
            />
            <CardTitle>Mídias e servidor</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-normal text-fg-2">
            <p>
              Avatares e banners em tamanho cheio, cargos automáticos para quem
              entra e zip de emojis e stickers.
            </p>
          </CardContent>
          <CardFooter>
            <Button
              variant="ghost"
              size="sm"
              render={<a href={routeHref("commands")} />}
              nativeButton={false}
            >
              Explorar 25 comandos
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader className="gap-3">
            <img
              src="./assets/expressions/ace-09-empolgado.png"
              alt=""
              width={48}
              height={48}
              className="size-12 shrink-0"
            />
            <CardTitle>Papo reto com IA</CardTitle>
          </CardHeader>
          <CardContent className="text-sm leading-normal text-fg-2">
            <p>
              Mencione <span className="font-mono">@Ace</span> para tirar
              dúvidas, ver clima, bolsa, esportes e gerar gráficos em PNG.
            </p>
          </CardContent>
          <CardFooter>
            <Button
              variant="ghost"
              size="sm"
              render={<a href={routeHref("agent")} />}
              nativeButton={false}
            >
              Ver o agente IA
            </Button>
          </CardFooter>
        </Card>
      </section>

      <section className="mx-auto flex w-full max-w-2xl flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
            Veja o Ace em ação
          </h2>
          <Button
            variant="ghost"
            size="sm"
            render={<a href={routeHref("agent")} />}
            nativeButton={false}
          >
            Como funciona por dentro
          </Button>
        </div>

        <AgentPreview initialId="canvas" compact />
      </section>

      <section className="mx-auto flex w-full max-w-2xl flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
            Dúvidas rápidas
          </h2>
          <Button
            variant="ghost"
            size="sm"
            render={<a href={routeHref("docs", "inicio")} />}
            nativeButton={false}
          >
            Documentação completa
          </Button>
        </div>

        <Accordion defaultValue={["prefixo"]}>
          {HOME_FAQ.map((item) => (
            <AccordionItem key={item.value} value={item.value}>
              <AccordionTrigger>{item.question}</AccordionTrigger>
              <AccordionContent>{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <section className="mx-auto w-full max-w-3xl">
        <Card variant="glow">
          <CardHeader className="gap-3">
            <img
              src="./assets/expressions/ace-02-feliz.png"
              alt=""
              width={56}
              height={56}
              className="size-14 shrink-0"
            />
            <CardTitle>Bora colocar o Ace no seu servidor?</CardTitle>
          </CardHeader>
          <CardFooter className="flex flex-wrap items-center gap-3">
            <Button
              variant="solid"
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
