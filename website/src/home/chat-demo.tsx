import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { moodById } from "./expressions";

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
  readonly avatar: string;
  readonly time: string;
  readonly bot?: boolean;
  readonly text: ReactNode;
  readonly tool?: DemoTool;
  readonly chart?: readonly ChartBar[];
};

type DemoScene = {
  readonly id: string;
  readonly label: string;
  readonly mood: string;
  readonly note: string;
  readonly lines: readonly DemoLine[];
};

const SCENES: readonly DemoScene[] = [
  {
    id: "conversa",
    label: "Conversa",
    mood: "feliz",
    note: "Uma pergunta, três pontos e nenhum painel.",
    lines: [
      {
        author: "Marina",
        avatar: "./assets/avatars/marina.png",
        time: "21:14",
        text: (
          <>
            <span className="mention">@Ace</span> resume o que rolou no
            #projetos hoje?
          </>
        ),
      },
      {
        author: "Ace",
        avatar: "./assets/expressions/ace-02-feliz.png",
        time: "21:14",
        bot: true,
        text: "Hoje teve três coisas: o protótipo da home ficou pronto, a votação do mapa fechou e o deploy foi para a canary. Quer que eu marque os responsáveis?",
        tool: { label: "Leu 42 mensagens do canal" },
      },
      {
        author: "Marina",
        avatar: "./assets/avatars/marina.png",
        time: "21:15",
        text: "marca o Lucas no deploy, por favor",
      },
      {
        author: "Ace",
        avatar: "./assets/expressions/ace-02-feliz.png",
        time: "21:15",
        bot: true,
        text: "Feito. O Lucas já recebeu o aviso no fio do deploy.",
      },
    ],
  },
  {
    id: "moderacao",
    label: "Moderação",
    mood: "pensativo",
    note: "O problema resolvido antes de virar assunto.",
    lines: [
      {
        author: "Kaio",
        avatar: "./assets/avatars/kaio.png",
        time: "18:02",
        text: (
          <>
            tem flood no <span className="channel">#geral</span> de novo
          </>
        ),
      },
      {
        author: "Ace",
        avatar: "./assets/expressions/ace-12-pensativo.png",
        time: "18:02",
        bot: true,
        text: "Já cuidei. Apliquei timeout de 10 minutos em dois membros e limpei as últimas 20 mensagens.",
        tool: {
          label: "Dois comandos executados",
          commands: ["a.timeout @usuario 10m flood", "a.clear 20"],
        },
      },
      {
        author: "Ace",
        avatar: "./assets/expressions/ace-12-pensativo.png",
        time: "18:03",
        bot: true,
        text: "Se voltar, é só chamar. Eu tranco o canal com a.lock.",
      },
    ],
  },
  {
    id: "graficos",
    label: "Gráficos",
    mood: "empolgado",
    note: "A resposta vira imagem, sem sair da conversa.",
    lines: [
      {
        author: "Lucas",
        avatar: "./assets/avatars/lucas.png",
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
        avatar: "./assets/expressions/ace-09-empolgado.png",
        time: "16:40",
        bot: true,
        text: "Fiz. Hollow Knight lidera com 48%, seguido de Celeste e Hades.",
        tool: { label: "Gráfico gerado como imagem" },
        chart: [
          { label: "Hollow Knight", pct: "48%", width: "80%" },
          { label: "Celeste", pct: "31%", width: "58%", soft: true },
          { label: "Hades", pct: "21%", width: "40%", soft: true },
        ],
      },
      {
        author: "Lucas",
        avatar: "./assets/avatars/lucas.png",
        time: "16:41",
        text: "mandou bem",
      },
      {
        author: "Ace",
        avatar: "./assets/expressions/ace-09-empolgado.png",
        time: "16:41",
        bot: true,
        text: "Sempre. Se quiser outro recorte, é só pedir.",
      },
    ],
  },
  {
    id: "cargos",
    label: "Cargos",
    mood: "encantado",
    note: "Cargos, prefixo e emojis em duas mensagens.",
    lines: [
      {
        author: "Bia",
        avatar: "./assets/avatars/bia.png",
        time: "10:08",
        text: (
          <>
            <span className="mention">@Ace</span> coloca o cargo @Membro em quem
            entrar e me mostra os emojis do servidor
          </>
        ),
      },
      {
        author: "Ace",
        avatar: "./assets/expressions/ace-13-encantado.png",
        time: "10:08",
        bot: true,
        text: "Pronto: @Membro entra automático e o prefixo segue a. São 15 emojis nesta página.",
        tool: {
          label: "Configuração aplicada",
          commands: ["a.autorole user @Membro", "a.emojilist"],
        },
      },
      {
        author: "Bia",
        avatar: "./assets/avatars/bia.png",
        time: "10:09",
        text: "e dá pra baixar todos?",
      },
      {
        author: "Ace",
        avatar: "./assets/expressions/ace-13-encantado.png",
        time: "10:09",
        bot: true,
        text: "Dá. O a.emojidump empacota tudo em um zip.",
      },
    ],
  },
];

function ChatLine({ line }: { readonly line: DemoLine }) {
  return (
    <div className="chat-line">
      <img
        className="chat-avatar"
        src={line.avatar}
        alt=""
        width={34}
        height={34}
        loading="lazy"
      />
      <div className="chat-line-main">
        <div className="chat-line-head">
          <span className="chat-author">{line.author}</span>
          {line.bot && <span className="chat-bot">bot</span>}
          <span className="chat-time">{line.time}</span>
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
            aria-label="Gráfico de jogos mais votados: Hollow Knight 48%, Celeste 31%, Hades 21%."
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
      </div>
    </div>
  );
}

export function ChatDemo() {
  const [activeId, setActiveId] = useState(SCENES[0]!.id);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const scene = SCENES.find((item) => item.id === activeId) ?? SCENES[0]!;
  const mood = moodById(scene.mood);

  const select = (id: string) => setActiveId(id);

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
    select(SCENES[next]!.id);
  };

  return (
    <div className="chat-layout">
      <div className="chat-side">
        <div
          className="scene-tabs"
          role="tablist"
          aria-label="Cenas da demonstração"
          aria-orientation="vertical"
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
              onClick={() => select(item.id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              <span className="scene-tab-dot" aria-hidden="true" />
              {item.label}
            </button>
          ))}
        </div>

        <p className="scene-note">{scene.note}</p>

        <div className="scene-mood">
          <img src={mood.src} alt="" width={30} height={30} />
          <span>
            Ace está <b>{mood.label.toLowerCase()}</b>
          </span>
        </div>
      </div>

      <div
        className="chat-window"
        role="tabpanel"
        id="chat-demo-panel"
        aria-labelledby={`scene-tab-${scene.id}`}
      >
        <div className="chat-top">
          <div className="chat-channel">
            <span className="chat-hash" aria-hidden="true">
              #
            </span>
            <b>papo-ia</b>
            <span className="chat-place">Fluxer</span>
          </div>
          <span className="chat-demo-tag">demonstração</span>
        </div>

        <p className="sr-only" aria-live="polite">
          Cena: {scene.label}.
        </p>

        <div className="chat-thread" key={scene.id}>
          {scene.lines.map((line, index) => (
            <ChatLine key={`${scene.id}-${line.author}-${index}`} line={line} />
          ))}
        </div>

        <div className="chat-compose" aria-hidden="true">
          <span className="compose-prefix">a.</span>
          <span className="compose-place">Mensagem para #papo-ia</span>
          <span className="compose-caret" />
        </div>
      </div>
    </div>
  );
}
