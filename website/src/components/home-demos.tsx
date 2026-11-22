import { useEffect, useState, type ReactNode } from "react";
import { ToolCall } from "@/components/lime/ai/tool-call";
import {
  Checkmark,
  ChevronLeft,
  ChevronRight,
  Icon,
} from "@/components/lime/icon";
import { Button } from "@/components/lime/ui/button";
import { Chip } from "@/components/lime/ui/chip";

export function Mention({ children }: { readonly children: ReactNode }) {
  return (
    <span className="inline-block rounded-sm bg-accent-wash px-1.5 py-0.5 font-medium text-accent-line">
      {children}
    </span>
  );
}

export function BotBadge() {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-sm bg-accent-wash px-1.5 py-0.5 text-xs leading-none font-semibold tracking-tight text-accent-line">
      <Icon icon={Checkmark} size={12} />
      <span>BOT</span>
    </span>
  );
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

type AgentSlide = {
  readonly id: string;
  readonly label: string;
  readonly author: string;
  readonly avatar: string;
  readonly face: string;
  readonly prompt: ReactNode;
  readonly runningLabel: string;
  readonly doneLabel: string;
  readonly doneDetail: string;
  readonly reply: ReactNode;
};

const AGENT_SLIDES: readonly AgentSlide[] = [
  {
    id: "charts",
    label: "Gráficos",
    author: "Marina",
    avatar: "./assets/avatars/marina.png",
    face: "./assets/expressions/ace-09-empolgado.png",
    prompt: (
      <>
        <Mention>@Ace</Mention> faz um gráfico com os votos da enquete
      </>
    ),
    runningLabel: "Desenhando gráfico em imagem...",
    doneLabel: "Desenhou o gráfico em imagem",
    doneDetail: "Pronto no chat",
    reply: (
      <div className="flex flex-col gap-2.5">
        <span>pronto, mandei a imagem com o resultado da enquete!</span>
        <div className="flex flex-col gap-2 rounded-panel border border-line bg-surface p-3.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs text-fg-2">
              <span>Noite de cinema</span>
              <span className="font-mono">54%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-control bg-surface-2">
              <div className="h-full w-4/5 rounded-control bg-ink" />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs text-fg-2">
              <span>Torneio indie</span>
              <span className="font-mono">31%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-control bg-surface-2">
              <div className="h-full w-1/2 rounded-control bg-line-strong" />
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "weather",
    label: "Clima",
    author: "Bia",
    avatar: "./assets/avatars/bia.png",
    face: "./assets/expressions/ace-12-pensativo.png",
    prompt: (
      <>
        <Mention>@Ace</Mention> vai chover em Curitiba hoje à noite?
      </>
    ),
    runningLabel: "Consultando previsão do tempo...",
    doneLabel: "Consultou a previsão do tempo",
    doneDetail: "Curitiba",
    reply:
      "em Curitiba agora faz 19°C com céu parcialmente nublado. chance baixa de chuva até a noite, pode sair tranquilo.",
  },
  {
    id: "live",
    label: "Cotações",
    author: "Kaio",
    avatar: "./assets/avatars/kaio.png",
    face: "./assets/expressions/ace-03-piscada.png",
    prompt: (
      <>
        <Mention>@Ace</Mention> quanto está o dólar hoje?
      </>
    ),
    runningLabel: "Buscando cotação atualizada...",
    doneLabel: "Buscou a cotação do dia",
    doneDetail: "Com fonte",
    reply:
      "dólar comercial atualizado na hora com a variação do dia e o link de referência logo abaixo pra você conferir.",
  },
  {
    id: "search",
    label: "Pesquisa",
    author: "Lucas",
    avatar: "./assets/avatars/lucas.png",
    face: "./assets/expressions/ace-02-feliz.png",
    prompt: (
      <>
        <Mention>@Ace</Mention> resume as novidades da última atualização
      </>
    ),
    runningLabel: "Pesquisando referências na web...",
    doneLabel: "Pesquisou referências na web",
    doneDetail: "3 fontes",
    reply:
      "juntei os pontos principais em 3 linhas e deixei os links oficiais no rodapé caso queira ler a nota completa.",
  },
];

export function AgentCarousel() {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<0 | 1 | 2>(reducedMotion ? 2 : 0);
  const [paused, setPaused] = useState(false);

  const slide = AGENT_SLIDES[index]!;

  useEffect(() => {
    if (reducedMotion) {
      setStage(2);
      return;
    }
    setStage(0);
    const t1 = window.setTimeout(() => setStage(1), 650);
    const t2 = window.setTimeout(() => setStage(2), 1600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [index, reducedMotion]);

  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % AGENT_SLIDES.length);
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [index, paused, reducedMotion]);

  const goPrev = () =>
    setIndex((prev) => (prev - 1 + AGENT_SLIDES.length) % AGENT_SLIDES.length);
  const goNext = () => setIndex((prev) => (prev + 1) % AGENT_SLIDES.length);

  return (
    <div
      className="flex flex-col overflow-hidden rounded-sheet border border-line bg-surface"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <div
          role="group"
          aria-label="Escolher exemplo do agente"
          className="flex flex-wrap items-center gap-1.5"
        >
          {AGENT_SLIDES.map((item, i) => (
            <Chip
              key={item.id}
              pressed={i === index}
              onPressedChange={() => setIndex(i)}
            >
              {item.label}
            </Chip>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Exemplo anterior"
            onClick={goPrev}
          >
            <Icon icon={ChevronLeft} size={16} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Próximo exemplo"
            onClick={goNext}
          >
            <Icon icon={ChevronRight} size={16} />
          </Button>
        </div>
      </div>

      <div className="flex min-h-72 flex-col justify-center gap-5 bg-page p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <img
            src={slide.avatar}
            alt={slide.author}
            width={32}
            height={32}
            className="size-8 shrink-0"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-semibold text-fg">
              {slide.author}
            </span>
            <div className="text-sm leading-normal text-fg">{slide.prompt}</div>
          </div>
        </div>

        {stage >= 1 && (
          <div className="flex items-start gap-3">
            <img
              src={slide.face}
              alt="Ace"
              width={32}
              height={32}
              className="size-8 shrink-0"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-fg">Ace</span>
                <BotBadge />
              </div>

              <div aria-live="polite">
                <ToolCall
                  status={stage === 1 ? "running" : "done"}
                  label={stage === 1 ? slide.runningLabel : slide.doneLabel}
                  detail={stage === 2 ? slide.doneDetail : undefined}
                />
              </div>

              {stage === 2 && (
                <div className="text-sm leading-normal text-fg">
                  {slide.reply}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

type ModStep = {
  readonly id: string;
  readonly label: string;
  readonly author: string;
  readonly avatar: string;
  readonly command: ReactNode;
  readonly reply: ReactNode;
};

const MOD_STEPS: readonly ModStep[] = [
  {
    id: "timeout",
    label: "a.timeout",
    author: "Rafael",
    avatar: "./assets/avatars/rafael.png",
    command: (
      <>
        a.timeout <Mention>@fulano</Mention> 10m flood no chat
      </>
    ),
    reply: (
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
    id: "lock",
    label: "a.lock",
    author: "Marina",
    avatar: "./assets/avatars/marina.png",
    command: (
      <>
        a.lock <Mention>#geral</Mention> manutenção
      </>
    ),
    reply: (
      <div className="flex flex-col gap-1">
        <span>
          Canal #geral <strong className="font-semibold">trancado</strong>!
          Ninguém mais consegue enviar mensagens lá por enquanto.
        </span>
        <span className="text-xs text-fg-3">╰ Motivo: manutenção</span>
      </div>
    ),
  },
  {
    id: "clear",
    label: "a.clear",
    author: "Rafael",
    avatar: "./assets/avatars/rafael.png",
    command: "a.clear 25",
    reply: (
      <span>
        Eu apaguei <strong className="font-semibold">25 mensagens</strong> deste
        canal!
      </span>
    ),
  },
];

export function ModerationDemo() {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [replied, setReplied] = useState(reducedMotion);
  const [paused, setPaused] = useState(false);

  const step = MOD_STEPS[index]!;

  useEffect(() => {
    if (reducedMotion) {
      setReplied(true);
      return;
    }
    setReplied(false);
    const t = window.setTimeout(() => setReplied(true), 800);
    return () => window.clearTimeout(t);
  }, [index, reducedMotion]);

  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % MOD_STEPS.length);
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [index, paused, reducedMotion]);

  return (
    <div
      className="flex flex-col overflow-hidden rounded-sheet border border-line bg-surface"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <span className="font-mono text-xs font-medium text-fg-3">
          #moderação
        </span>
        <div
          role="group"
          aria-label="Escolher comando de moderação"
          className="flex items-center gap-1.5"
        >
          {MOD_STEPS.map((item, i) => (
            <Chip
              key={item.id}
              pressed={i === index}
              onPressedChange={() => setIndex(i)}
            >
              {item.label}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex min-h-56 flex-col justify-center gap-5 bg-page p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <img
            src={step.avatar}
            alt={step.author}
            width={32}
            height={32}
            className="size-8 shrink-0"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-semibold text-fg">{step.author}</span>
            <div className="font-mono text-sm text-fg">{step.command}</div>
          </div>
        </div>

        {replied && (
          <div className="flex items-start gap-3">
            <img
              src="./assets/expressions/ace-03-piscada.png"
              alt="Ace"
              width={32}
              height={32}
              className="size-8 shrink-0"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-fg">Ace</span>
                <BotBadge />
              </div>
              <div className="text-sm leading-normal text-fg">{step.reply}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
