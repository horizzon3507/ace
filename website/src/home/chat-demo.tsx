import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ChatMessage, useChatMotion } from "./chat-message";

type ChartBar = {
  readonly label: string;
  readonly pct: string;
  readonly width: string;
  readonly soft?: boolean;
};

type DemoTool = {
  readonly label: string;
  readonly commands?: readonly string[];
};

type DemoLine = {
  readonly author: string;
  readonly time: string;
  readonly bot?: boolean;
  readonly text: ReactNode;
  readonly tool?: DemoTool;
  readonly chart?: readonly ChartBar[];
};

type DemoScene = {
  readonly id: string;
  readonly label: string;
  readonly note: string;
  readonly lines: readonly DemoLine[];
};

const SCENES: readonly DemoScene[] = [
  {
    id: "conversa",
    label: "Conversa",
    note: "Resumo do canal em uma resposta",
    lines: [
      {
        author: "Marina",
        time: "21:14",
        text: (
          <>
            <span className="mention">@Ace</span> resume o que rolou no{" "}
            <span className="channel">#projetos</span> hoje?
          </>
        ),
      },
      {
        author: "Ace",
        time: "21:14",
        bot: true,
        text: "Hoje teve três coisas: o protótipo da home ficou pronto, a votação do mapa fechou e o deploy foi para a canary. Quer que eu marque os responsáveis?",
        tool: { label: "Leu 42 mensagens de #projetos" },
      },
      {
        author: "Marina",
        time: "21:15",
        text: "marca o Lucas no deploy, por favor",
      },
      {
        author: "Ace",
        time: "21:15",
        bot: true,
        text: "Feito. O Lucas já recebeu o aviso no fio do deploy.",
      },
      { author: "Marina", time: "21:16", text: "e qual foi o mapa escolhido?" },
      { author: "Ace", time: "21:16", bot: true, text: "O grupo escolheu Estação. A votação terminou às 20h." },
    ],
  },
  {
    id: "moderacao",
    label: "Moderação",
    note: "Timeout e limpeza no mesmo pedido",
    lines: [
      {
        author: "Kaio",
        time: "18:02",
        text: (
          <>
            tem flood no <span className="channel">#geral</span> de novo
          </>
        ),
      },
      {
        author: "Ace",
        time: "18:02",
        bot: true,
        text: "Já resolvi. Apliquei timeout de 10 minutos em dois membros e apaguei as últimas 20 mensagens.",
        tool: {
          label: "Dois comandos executados",
          commands: ["a.timeout @renan 10m flood", "a.clear 20"],
        },
      },
      {
        author: "Kaio",
        time: "18:03",
        text: "e se o flood voltar?",
      },
      {
        author: "Ace",
        time: "18:03",
        bot: true,
        text: "Se voltar, é só chamar que eu tranco o canal com a.lock.",
      },
      { author: "Kaio", time: "18:04", text: "e pra abrir depois?" },
      { author: "Ace", time: "18:04", bot: true, text: "Use a.unlock no canal quando o grupo puder voltar a escrever." },
    ],
  },
  {
    id: "graficos",
    label: "Gráficos",
    note: "Gráfico renderizado direto no canal",
    lines: [
      {
        author: "Lucas",
        time: "16:40",
        text: (
          <>
            <span className="mention">@Ace</span> faz um gráfico dos jogos mais
            votados da semana?
          </>
        ),
      },
      {
        author: "Ace",
        time: "16:40",
        bot: true,
        text: "Pronto. Hollow Knight lidera com 48%, seguido de Celeste (31%) e Hades (21%).",
        tool: { label: "Gráfico gerado como imagem" },
        chart: [
          { label: "Hollow Knight", pct: "48%", width: "100%" },
          { label: "Celeste", pct: "31%", width: "65%", soft: true },
          { label: "Hades", pct: "21%", width: "44%", soft: true },
        ],
      },
      {
        author: "Lucas",
        time: "16:41",
        text: "quantos pontos separam o primeiro do segundo?",
      },
      {
        author: "Ace",
        time: "16:41",
        bot: true,
        text: "São 17 pontos percentuais. Hollow Knight tem 48% e Celeste tem 31%.",
      },
      { author: "Lucas", time: "16:42", text: "os dois últimos juntos passariam o primeiro?" },
      { author: "Ace", time: "16:42", bot: true, text: "Sim. Celeste e Hades somam 52%, quatro pontos acima de Hollow Knight." },
    ],
  },
  {
    id: "cargos",
    label: "Cargos",
    note: "Autorole e lista de emojis pelo chat",
    lines: [
      {
        author: "Bia",
        time: "10:08",
        text: (
          <>
            <span className="mention">@Ace</span> coloca o cargo{" "}
            <span className="mention">@Membro</span> em quem entrar e me mostra
            os emojis do servidor
          </>
        ),
      },
      {
        author: "Ace",
        time: "10:08",
        bot: true,
        text: "Pronto: @Membro entra automático em novos membros. Encontrei 15 emojis nesta página.",
        tool: {
          label: "Configuração aplicada",
          commands: ["a.ajuda", "a.emojilist"],
        },
      },
      {
        author: "Bia",
        time: "10:09",
        text: "e dá pra baixar todos?",
      },
      {
        author: "Ace",
        time: "10:09",
        bot: true,
        text: "Dá. O a.emojidump empacota tudo em um zip.",
      },
      { author: "Bia", time: "10:10", text: "qual comando eu mando mesmo?" },
      { author: "Ace", time: "10:10", bot: true, text: "Manda a.emojidump aqui no canal." },
    ],
  },
];

function HashIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: "block" }}
    >
      <path d="M6.5 2.5L4.5 13.5M11.5 2.5L9.5 13.5M2.5 6H14M2 10H13.5" />
    </svg>
  );
}

function ReturnIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: "block", marginLeft: "auto", flexShrink: 0 }}
    >
      <path d="M13 3.5V7.5C13 8.6 12.1 9.5 11 9.5H3.5" />
      <path d="M6.5 6.5L3.5 9.5L6.5 12.5" />
    </svg>
  );
}

function ChatLine({
  line,
  active,
  index,
}: {
  readonly line: DemoLine;
  readonly active: boolean;
  readonly index: number;
}) {
  return (
    <ChatMessage author={line.author} bot={line.bot} index={index} active={active}>
      <div className="chat-line-head">
        <span className="chat-author">{line.author}</span>
        {line.bot && <span className="chat-bot">Bot</span>}
        <time className="chat-time" dateTime={line.time}>
          {line.time}
        </time>
      </div>
      <p className="chat-text">{line.text}</p>
      {line.tool && (
        <div className="chat-tool">
          <span className="tool-mark" aria-hidden="true" />
          <span className="tool-label">{line.tool.label}</span>
          {line.tool.commands && (
            <span className="tool-commands">
              {line.tool.commands.map((command) => (
                <code key={command}>{command}</code>
              ))}
            </span>
          )}
        </div>
      )}
      {line.chart && (
        <div
          className="chat-chart"
          role="img"
          aria-label={`Gráfico de jogos mais votados: ${line.chart.map((bar) => `${bar.label} ${bar.pct}`).join(", ")}`}
        >
          <span className="chart-title">Mais votados da semana</span>
          {line.chart.map((bar) => (
            <div className="chart-item" key={bar.label}>
              <div className="chart-meta">
                <span>{bar.label}</span>
                <span>{bar.pct}</span>
              </div>
              <div className="chart-track">
                <span
                  className={bar.soft ? "chart-fill soft" : "chart-fill"}
                  style={{ width: bar.width }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </ChatMessage>
  );
}

export function ChatDemo() {
  const [activeId, setActiveId] = useState(SCENES[0]!.id);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const { ref, motion, selectMotion } = useChatMotion();
  const leaveTimerRef = useRef<number | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const scene = SCENES.find((item) => item.id === activeId) ?? SCENES[0]!;

  useEffect(() => () => {
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
  }, []);

  const select = (id: string, keyboard: boolean) => {
    if (id === activeId) return;
    selectMotion(keyboard);
    setActiveId(id);
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    if (keyboard || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLeavingId(null);
      return;
    }
    setLeavingId(activeId);
    leaveTimerRef.current = window.setTimeout(() => {
      setLeavingId(null);
      leaveTimerRef.current = null;
    }, 160);
  };

  const onTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = (index + 1) % SCENES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next = (index - 1 + SCENES.length) % SCENES.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = SCENES.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    tabRefs.current[next]?.focus();
    select(SCENES[next]!.id, true);
  };

  return (
    <div className="chat-demo">
      <div className="chat-toolbar">
        <div
          className="scene-tabs"
          role="tablist"
          aria-label="Cenas da demonstração"
          aria-orientation="horizontal"
        >
          {SCENES.map((item, index) => (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`scene-tab-${item.id}`}
              aria-selected={item.id === scene.id}
              aria-controls="chat-demo-panel"
              tabIndex={item.id === scene.id ? 0 : -1}
              className="scene-tab"
              onClick={(event) => select(item.id, event.detail === 0)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="chat-window"
        role="tabpanel"
        id="chat-demo-panel"
        aria-labelledby={`scene-tab-${scene.id}`}
        tabIndex={0}
      >
        <div className="chat-top">
          <div className="chat-channel">
            <span className="chat-hash" aria-hidden="true">
              <HashIcon />
            </span>
            <b>papo-ia</b>
            <span className="chat-place">Fluxer</span>
          </div>
          <span className="chat-demo-tag" key={scene.id}>
            {scene.note}
          </span>
        </div>

        <p className="sr-only" aria-live="polite">
          Cena: {scene.label}
        </p>

        <div className="chat-thread" ref={ref} data-motion={motion}>
          {SCENES.filter(
            (item) => item.id === scene.id || item.id === leavingId,
          ).map((item) => {
            const state =
              item.id === scene.id
                ? "active"
                : item.id === leavingId
                  ? "leaving"
                  : "idle";
            return (
              <div
                key={item.id}
                className="chat-scene"
                data-state={state}
                aria-hidden={state !== "active"}
              >
                {item.lines.map((line, index) => (
                  <ChatLine
                    key={`${item.id}-${line.author}-${index}`}
                    line={line}
                    index={index}
                    active={state === "active"}
                  />
                ))}
              </div>
            );
          })}
        </div>

        <div className="chat-compose" aria-hidden="true">
          <span className="compose-prefix">a.</span>
          <span className="compose-place">Mensagem para #papo-ia</span>
          <span className="compose-caret" />
          <ReturnIcon />
        </div>
      </div>
    </div>
  );
}
