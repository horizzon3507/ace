import { useState } from "react";
import { AI_DEMO_SCENARIOS, type AiDemoScenario } from "@/data/docs";
import { routeHref } from "@/lib/router";
import { SubpageHero } from "./subpage";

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

const DEMO_USERS: Record<
  string,
  { readonly author: string; readonly avatar: string; readonly time: string }
> = {
  canvas: {
    author: "Marina",
    avatar: "./assets/avatars/marina.png",
    time: "16:40",
  },
  weather: {
    author: "Bia",
    avatar: "./assets/avatars/bia.png",
    time: "18:12",
  },
  market: {
    author: "Kaio",
    avatar: "./assets/avatars/kaio.png",
    time: "09:27",
  },
  deep: {
    author: "Lucas",
    avatar: "./assets/avatars/lucas.png",
    time: "21:03",
  },
};

function scenarioFromSuggestion(
  suggestion: string,
  fallback: AiDemoScenario,
): AiDemoScenario {
  const lower = suggestion.toLocaleLowerCase("pt-BR");
  if (lower.includes("clima") || lower.includes("curitiba")) {
    return AI_DEMO_SCENARIOS.find((item) => item.id === "weather") ?? fallback;
  }
  if (lower.includes("dólar") || lower.includes("cotação")) {
    return AI_DEMO_SCENARIOS.find((item) => item.id === "market") ?? fallback;
  }
  if (lower.includes("vôlei") || lower.includes("regras")) {
    return AI_DEMO_SCENARIOS.find((item) => item.id === "deep") ?? fallback;
  }
  if (lower.includes("gráfico") || lower.includes("jogos")) {
    return AI_DEMO_SCENARIOS.find((item) => item.id === "canvas") ?? fallback;
  }
  return fallback;
}

function PromptText({ prompt }: { readonly prompt: string }) {
  if (!prompt.startsWith("@Ace")) return <>{prompt}</>;
  return (
    <>
      <span className="mention">@Ace</span>
      {prompt.slice(4)}
    </>
  );
}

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
    >
      <path d="M6.5 2.5L4.5 13.5M11.5 2.5L9.5 13.5M2.5 6H14M2 10H13.5" />
    </svg>
  );
}

function AgentScenarioChat({
  scenario,
  onScenarioChange,
}: {
  readonly scenario: AiDemoScenario;
  readonly onScenarioChange: (id: string) => void;
}) {
  const user = DEMO_USERS[scenario.id] ?? DEMO_USERS.canvas!;

  return (
    <div className="chat-window agent-chat-window">
      <div className="chat-top">
        <div className="chat-channel">
          <span className="chat-hash" aria-hidden="true">
            <HashIcon />
          </span>
          <b>papo-ia</b>
          <span className="chat-place">Fluxer</span>
        </div>
        <span className="chat-demo-tag">Exemplo</span>
      </div>

      <p className="sr-only" aria-live="polite">
        Exemplo: {scenario.title}
      </p>

      <div className="chat-thread" key={scenario.id}>
        <div className="chat-line">
          <img
            className="chat-avatar"
            src={user.avatar}
            alt=""
            width={32}
            height={32}
            loading="eager"
            decoding="async"
          />
          <div className="chat-line-main">
            <div className="chat-line-head">
              <span className="chat-author">{user.author}</span>
              <time className="chat-time" dateTime={user.time}>
                {user.time}
              </time>
            </div>
            <p className="chat-text">
              <PromptText prompt={scenario.prompt} />
            </p>
          </div>
        </div>

        <div className="chat-line">
          <img
            className="chat-avatar"
            src={scenario.expression}
            alt=""
            width={32}
            height={32}
            loading="eager"
            decoding="async"
          />
          <div className="chat-line-main">
            <div className="chat-line-head">
              <span className="chat-author">Ace</span>
              <span className="chat-bot">Bot</span>
              <time className="chat-time" dateTime={user.time}>
                {user.time}
              </time>
            </div>
            <p className="chat-text">{scenario.reply}</p>
          </div>
        </div>
      </div>

      <div className="agent-suggestions">
        <span className="agent-suggestions-label">Sugestões sincronizadas</span>
        <div className="agent-suggestions-row">
          {scenario.followUps.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="cmds-chip agent-suggestion"
              onClick={() =>
                onScenarioChange(
                  scenarioFromSuggestion(suggestion, scenario).id,
                )
              }
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AgentPage() {
  const [demoId, setDemoId] = useState("canvas");
  const scenario =
    AI_DEMO_SCENARIOS.find((item) => item.id === demoId) ??
    AI_DEMO_SCENARIOS[0]!;

  return (
    <main id="conteudo" tabIndex={-1}>
      <SubpageHero
        seed={71}
        kicker="Ace / Agente"
        titleId="agent-title"
        title="Converse com o Ace"
        lede={
          <>
            Chame <code>@Ace</code> em qualquer canal, responda uma mensagem
            dele ou mande uma DM. Ele conversa no ritmo do seu servidor e ajuda
            com pesquisas, clima, placares e gráficos.
          </>
        }
        meta={
          <>
            <span>Menção, resposta ou DM</span>
            <span>Respostas no próprio chat</span>
            <span>{AI_DEMO_SCENARIOS.length} exemplos interativos</span>
          </>
        }
      />

      <div className="rails">
        <section className="page-section agent-page" aria-labelledby="agent-demo-title">
          <div className="page-heading">
            <h2 id="agent-demo-title">Veja exemplos no chat</h2>
            <p>
              Escolha um dos quatro cenários ou use uma sugestão dentro da
              conversa. Os dois controles ficam sincronizados e trocam o exemplo
              exibido sem sair da página.
            </p>
          </div>

          <div className="agent-demo-grid">
            <div className="agent-demo-side">
              <div
                className="agent-scenario-selector"
                role="group"
                aria-label="Selecionar exemplo de conversa com o Ace"
              >
                {AI_DEMO_SCENARIOS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="scene-tab"
                    aria-pressed={item.id === scenario.id}
                    onClick={() => setDemoId(item.id)}
                  >
                    {item.id === "canvas" && "Gráficos"}
                    {item.id === "weather" && "Clima"}
                    {item.id === "market" && "Cotações"}
                    {item.id === "deep" && "Pesquisa"}
                  </button>
                ))}
              </div>

              <div className="agent-callout">
                <h3>Como chamar no servidor</h3>
                <ul>
                  <li>
                    <b>Mencione @Ace</b>
                    <span>
                      Faça sua pergunta direto em qualquer canal do servidor.
                    </span>
                  </li>
                  <li>
                    <b>Responda uma mensagem dele</b>
                    <span>
                      Continue a conversa de onde parou sem precisar repetir o
                      contexto.
                    </span>
                  </li>
                  <li>
                    <b>Envie uma DM</b>
                    <span>
                      Converse no privado quando quiser testar ideias com calma.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <AgentScenarioChat
              scenario={scenario}
              onScenarioChange={setDemoId}
            />
          </div>

          <div className="agent-capabilities" aria-labelledby="agent-capabilities-title">
            <div className="page-heading">
              <h2 id="agent-capabilities-title">O que você pode pedir</h2>
              <p>
                Tudo acontece no mesmo papo, sem precisar decorar comandos
                extras.
              </p>
            </div>

            <ul className="agent-capability-list">
              {AGENT_CAPABILITIES.map((item, index) => (
                <li key={item.id}>
                  <span className="agent-capability-index">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="agent-docs-note">
            <h2>Quer mais ideias de conversa?</h2>
            <p>
              Veja exemplos de perguntas, respostas e usos do dia a dia na
              documentação do agente.
            </p>
            <a className="text-link" href={routeHref("docs", "agente-ia")}>
              Ler sobre o agente
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
