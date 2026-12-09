import type { ReactNode } from "react";
import { ACE_META } from "@/data/ace";
import { CHANGELOG_RELEASES } from "@/data/docs";
import { useLiveBotStatus } from "@/lib/live-status";
import { routeHref } from "@/lib/router";

type FaqItem = {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
};

type Pillar = {
  readonly index: string;
  readonly title: string;
  readonly description: string;
};

type ChartBar = {
  readonly label: string;
  readonly pct: string;
  readonly width: string;
  readonly soft?: boolean;
};

const HERO_FACES: readonly { readonly src: string; readonly alt: string }[] = [
  { src: "./assets/expressions/ace-01-normal.png", alt: "Ace normal" },
  { src: "./assets/expressions/ace-02-feliz.png", alt: "Ace feliz" },
  { src: "./assets/expressions/ace-03-piscada.png", alt: "Ace piscando" },
  { src: "./assets/expressions/ace-09-empolgado.png", alt: "Ace empolgado" },
];

const PILLARS: readonly Pillar[] = [
  {
    index: "01",
    title: "Conversa natural no chat",
    description:
      "Mencione @Ace, responda uma mensagem ou mande DM para pesquisar, tirar dúvidas e gerar gráficos.",
  },
  {
    index: "02",
    title: "Moderação em segundos",
    description:
      "Silencie membros, tranque canais, limpe mensagens em lote e registre o motivo direto no chat.",
  },
  {
    index: "03",
    title: "Feito para comunidades",
    description:
      "Prefixo próprio por servidor, cargos automáticos para novos membros e backup completo de emojis.",
  },
];

const CHART_BARS: readonly ChartBar[] = [
  { label: "Hollow Knight", pct: "48%", width: "80%" },
  { label: "Celeste", pct: "31%", width: "60%", soft: true },
  { label: "Hades", pct: "21%", width: "40%", soft: true },
];

const FAQ_ITEMS: readonly FaqItem[] = [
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

/* Conteúdo estático do design. O status ao vivo substitui os números quando /api/status responde. */
const FALLBACK_STATUS = {
  online: true,
  guilds: 6,
  ping: 516 as number | null,
  commands: 30,
};

/* Atmosfera de céu inspirada nas referências: wash aéreo, nuvens em halftone
   (grade de bolinhas mascarada por formas suaves) e mosaico pixel-grid.
   Tudo decorativo e estático por padrão; o SVG usa IDs únicos por instância. */
function SkyAtmosphere({ id }: { readonly id: string }) {
  const fineDots = `${id}-fine`;
  const denseDots = `${id}-dense`;
  const cloudMask = `${id}-cloud-mask`;
  const coreMask = `${id}-core-mask`;
  const softBlur = `${id}-soft-blur`;
  const tightBlur = `${id}-tight-blur`;

  return (
    <div className="sky" aria-hidden="true">
      <div className="sky-wash" />
      <div className="sky-grid" />
      <svg
        className="sky-clouds"
        viewBox="0 0 1200 620"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <pattern id={fineDots} width="11" height="11" patternUnits="userSpaceOnUse">
            <circle className="sky-dot" cx="5.5" cy="5.5" r="2.25" />
          </pattern>
          <pattern id={denseDots} width="11" height="11" patternUnits="userSpaceOnUse">
            <circle className="sky-dot sky-dot-dense" cx="5.5" cy="5.5" r="3.05" />
          </pattern>
          <filter id={softBlur} x="-45%" y="-90%" width="190%" height="280%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
          <filter id={tightBlur} x="-45%" y="-90%" width="190%" height="280%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
          <mask
            id={cloudMask}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="1200"
            height="620"
          >
            <rect width="1200" height="620" fill="#000" />
            <g fill="#fff" filter={`url(#${softBlur})`}>
              <ellipse cx="110" cy="90" rx="100" ry="24" />
              <ellipse cx="215" cy="74" rx="72" ry="17" />
              <ellipse cx="300" cy="110" rx="55" ry="13" />
              <ellipse cx="430" cy="150" rx="64" ry="14" />
              <ellipse cx="590" cy="120" rx="100" ry="24" />
              <ellipse cx="700" cy="98" rx="72" ry="18" />
              <ellipse cx="880" cy="104" rx="130" ry="32" />
              <ellipse cx="1005" cy="80" rx="100" ry="22" />
              <ellipse cx="1090" cy="120" rx="62" ry="14" />
              <ellipse cx="520" cy="190" rx="52" ry="10" />
              <ellipse cx="950" cy="182" rx="60" ry="11" />
            </g>
          </mask>
          <mask
            id={coreMask}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="1200"
            height="620"
          >
            <rect width="1200" height="620" fill="#000" />
            <g fill="#fff" filter={`url(#${tightBlur})`}>
              <ellipse cx="110" cy="90" rx="62" ry="14" />
              <ellipse cx="215" cy="74" rx="45" ry="10" />
              <ellipse cx="300" cy="110" rx="34" ry="8" />
              <ellipse cx="430" cy="150" rx="40" ry="8" />
              <ellipse cx="590" cy="120" rx="62" ry="14" />
              <ellipse cx="700" cy="98" rx="45" ry="10" />
              <ellipse cx="880" cy="104" rx="80" ry="19" />
              <ellipse cx="1005" cy="80" rx="62" ry="13" />
              <ellipse cx="1090" cy="120" rx="38" ry="8" />
            </g>
          </mask>
        </defs>
        <rect
          width="1200"
          height="620"
          fill={`url(#${fineDots})`}
          mask={`url(#${cloudMask})`}
        />
        <rect
          width="1200"
          height="620"
          fill={`url(#${denseDots})`}
          mask={`url(#${coreMask})`}
        />
      </svg>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M4.2 7.1 6.2 9l3.6-4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChatMessage({
  author,
  avatar,
  time,
  bot = false,
  children,
}: {
  readonly author: string;
  readonly avatar: string;
  readonly time: string;
  readonly bot?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div className="msg">
      <img className="msg-avatar" src={avatar} alt="" width={32} height={32} />
      <div className="msg-main">
        <div className="msg-head">
          <span className="msg-author">{author}</span>
          {bot && <span className="msg-bot">Bot</span>}
          <span className="msg-time">{time}</span>
        </div>
        <p className="msg-text">{children}</p>
      </div>
    </div>
  );
}

function InvitePill() {
  return (
    <div className="invite">
      <span className="invite-url">@ace</span>
      <a
        className="btn"
        data-tone="primary"
        data-size="md"
        href={ACE_META.inviteUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Adicionar ao Fluxer
      </a>
    </div>
  );
}

function StatusLine() {
  const liveStatus = useLiveBotStatus();

  const status = liveStatus
    ? {
        online: liveStatus.online,
        guilds: liveStatus.guilds,
        ping: liveStatus.ping,
        commands: liveStatus.commandsCount || 30,
      }
    : FALLBACK_STATUS;

  return (
    <div className="status" data-tone="plain" aria-live="polite">
      <span
        className="status-dot"
        data-tone={status.online ? undefined : "unstable"}
        aria-hidden="true"
      />
      <span className="status-strong">{status.online ? "Online" : "Offline"}</span>
      <span className="status-sep" aria-hidden="true">
        ·
      </span>
      <span className="status-mono">
        {status.guilds} {status.guilds === 1 ? "servidor" : "servidores"}
      </span>
      {status.ping !== null && (
        <>
          <span className="status-sep" aria-hidden="true">
            ·
          </span>
          <span className="status-mono">{status.ping}ms</span>
        </>
      )}
      <span className="status-sep" aria-hidden="true">
        ·
      </span>
      <span className="status-mono">{status.commands} comandos</span>
    </div>
  );
}

export function HomePage() {
  const latestRelease = CHANGELOG_RELEASES[0]!;
  const badgeTone =
    latestRelease.channel === "stable"
      ? "success"
      : latestRelease.channel === "canary"
        ? "accent"
        : "neutral";

  return (
    <main>
      <section className="hero">
        <SkyAtmosphere id="hero-sky" />

        <div className="faces">
          {HERO_FACES.map((face) => (
            <img
              key={face.src}
              src={face.src}
              alt={face.alt}
              width={44}
              height={44}
            />
          ))}
        </div>

        <h1>Um bot leve e expressivo para o seu servidor</h1>

        <p>
          Cuido da moderação, entrego cargos automáticos, organizo emojis e
          converso com quem chama <span className="mention">@Ace</span>.
        </p>

        <div className="hero-cta">
          <InvitePill />
        </div>

        <div className="hero-status">
          <StatusLine />
        </div>
      </section>

      <section className="sec chat-section">
        <div className="section-head">
          <h2>Tudo acontece no chat</h2>
          <p>
            Mencione <span className="mention">@Ace</span>, responda uma
            mensagem dele ou mande uma DM. Ele pesquisa com fontes, checa o
            clima, acompanha placares e gera gráficos em imagem.
          </p>
        </div>

        <div className="demo">
          <div className="demo-head">
            <img
              src="./assets/expressions/ace-01-normal.png"
              alt=""
              width={24}
              height={24}
            />
            <b>#papo-ia</b>
            <span>converse, tire dúvidas ou peça imagens direto no chat</span>
          </div>

          <ChatMessage
            author="Marina"
            avatar="./assets/avatars/marina.png"
            time="19:42"
          >
            <span className="mention">@Ace</span> faz um gráfico comparando os
            jogos mais votados da semana
          </ChatMessage>

          <div className="tool">
            <CheckIcon />
            <span>Desenhou o gráfico em imagem</span>
            <em>Pronto no chat</em>
          </div>

          <ChatMessage
            author="Ace"
            avatar="./assets/expressions/ace-01-normal.png"
            time="19:42"
            bot
          >
            pronto, mandei o gráfico aqui! Hollow Knight liderou a votação com
            folga nesta semana.
          </ChatMessage>

          <div className="chart">
            <b>Mais votados da semana</b>
            {CHART_BARS.map((bar) => (
              <div key={bar.label}>
                <div className="chart-row">
                  <span>{bar.label}</span>
                  <span>{bar.pct}</span>
                </div>
                <div className="track">
                  <div
                    className={bar.soft ? "fill soft" : "fill"}
                    style={{ width: bar.width }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="composer">Conversar em #papo-ia...</div>
        </div>
      </section>

      <section className="sec pillars">
        <div className="three">
          {PILLARS.map((pillar) => (
            <div key={pillar.index} className="pillar">
              <span className="pillar-idx">{pillar.index}</span>
              <h3 className="pillar-title">{pillar.title}</h3>
              <p className="pillar-desc">{pillar.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="statement">
        <h2>Moderação direta, sem perder tempo</h2>
        <p>
          Quando o chat esquenta, ninguém quer caçar botão em painel. Com
          comandos curtos você silencia, tranca canais, limpa mensagens em lote
          e registra o motivo na hora.
        </p>
        <div className="row">
          <a
            className="btn"
            data-tone="outline"
            data-size="md"
            href={routeHref("commands")}
          >
            Ver comandos
          </a>
          <a
            className="btn"
            data-tone="ghost"
            data-size="md"
            href={routeHref("docs", "moderacao")}
          >
            Guia de moderação
          </a>
        </div>
      </section>

      <section className="sec faq">
        <div className="section-head">
          <h2>Perguntas frequentes</h2>
        </div>

        <div className="faq-list">
          {FAQ_ITEMS.map((faq) => (
            <details key={faq.id} className="faq-item">
              <summary>
                <span>{faq.question}</span>
                <span className="plus" aria-hidden="true" />
              </summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="release">
        <p className="release-label">Última atualização</p>

        <div className="release-meta">
          <span className="version">{latestRelease.version}</span>
          <span className="badge" data-tone={badgeTone}>
            {latestRelease.channel}
          </span>
          <span className="date">{latestRelease.date}</span>
        </div>

        <p>{latestRelease.summary}</p>

        <ul>
          {latestRelease.highlights.slice(0, 2).map((highlight) => (
            <li key={highlight}>{highlight}</li>
          ))}
        </ul>

        <a className="link-arrow" href={routeHref("changelog")}>
          Ver histórico completo
        </a>
      </section>

      <section className="cta">
        <div className="cta-band">
          <SkyAtmosphere id="cta-sky" />

          <h2>Coloque o Ace no seu servidor</h2>
          <p>
            Leve o Ace para a sua comunidade e comece a usar na hora para
            conversar no chat, gerar imagens e organizar o servidor.
          </p>

          <div className="invite-wrap">
            <InvitePill />
          </div>

          <small>
            O projeto é aberto e gratuito, sob {ACE_META.licenseName}. Rode o seu
            próprio Ace seguindo o passo a passo.
          </small>
        </div>
      </section>
    </main>
  );
}
