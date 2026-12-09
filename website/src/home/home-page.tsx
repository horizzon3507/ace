import { useState } from "react";
import { ACE_COMMANDS, ACE_META } from "@/data/ace";
import { CHANGELOG_RELEASES, type ChangelogRelease } from "@/data/docs";
import { useLiveBotStatus } from "@/lib/live-status";
import { routeHref } from "@/lib/router";
import { ChatDemo } from "./chat-demo";
import { ACE_MOODS, DEFAULT_MOOD, moodById } from "./expressions";
import { HalftoneSky } from "./halftone-sky";
import { useHomeDark } from "./home-theme";
import { PixelMosaic } from "./pixel-mosaic";

type FaqItem = {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
};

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
      "Todo o código do Ace está aberto no GitHub sob AGPL-3.0. Você pode explorar, sugerir melhorias ou rodar a sua própria versão seguindo a documentação.",
  },
];

const CHANNEL_LABEL: Record<ChangelogRelease["channel"], string> = {
  canary: "canary",
  stable: "estável",
  alpha: "alpha",
};

const FEATURE_COMMANDS = {
  moderation: ["a.timeout", "a.lock", "a.clear", "a.purge"],
  identity: ["a.setprefix", "a.autorole", "a.novato", "a.emojidump"],
} as const;

function LiveStatus() {
  const live = useLiveBotStatus();
  const commands = live?.commandsCount || ACE_COMMANDS.length;

  return (
    <div className="live-status" aria-live="polite">
      {live && (
        <span
          className="live-dot"
          data-state={live.online ? "online" : "offline"}
          aria-hidden="true"
        />
      )}
      <span className="live-strong">
        {live ? (live.online ? "Online agora" : "Fora do ar") : "Código aberto"}
      </span>
      {live && (
        <>
          <span className="live-sep" aria-hidden="true">
            ·
          </span>
          <span>
            {live.guilds} {live.guilds === 1 ? "servidor" : "servidores"}
          </span>
          {live.ping !== null && (
            <>
              <span className="live-sep" aria-hidden="true">
                ·
              </span>
              <span>{live.ping} ms</span>
            </>
          )}
        </>
      )}
      <span className="live-sep" aria-hidden="true">
        ·
      </span>
      <span>{commands} comandos</span>
    </div>
  );
}

function HeroStage() {
  const [moodId, setMoodId] = useState(DEFAULT_MOOD.id);
  const mood = moodById(moodId);

  return (
    <div className="ace-stage">
      <div className="stage-visual">
        <div className="stage-halo" aria-hidden="true" />
        <div className="stage-orbit" aria-hidden="true" />
        <img
          className="ace-orb"
          src={mood.src}
          alt={`Ace com expressão ${mood.label.toLowerCase()}`}
          width={512}
          height={512}
          fetchPriority="high"
        />
      </div>

      <div className="stage-base">
        <div className="stage-caption" aria-live="polite">
          <span className="stage-mood">Agora · {mood.label}</span>
          <p>{mood.line}</p>
        </div>

        <div
          className="mood-dock"
          role="group"
          aria-label="Escolher a expressão do Ace"
        >
          {ACE_MOODS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="mood-button"
              aria-label={`Expressão ${item.label}`}
              aria-pressed={item.id === mood.id}
              title={item.label}
              onClick={() => setMoodId(item.id)}
            >
              <img src={item.src} alt="" width={32} height={32} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Hero() {
  const dark = useHomeDark();

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-sky" aria-hidden="true">
          <HalftoneSky seed={19} dark={dark} className="hero-halftone" />
        </div>
        <div className="hero-scrim" aria-hidden="true" />

        <div className="wrap hero-grid">
          <div className="hero-copy">
            <h1 id="hero-title">
              O <span className="sky-word">céu</span> do seu servidor.
            </h1>
            <p className="hero-lede">
              O Ace modera, organiza cargos e emojis e conversa com a sua
              comunidade no Fluxer. Comandos curtos para o dia a dia e uma IA
              que entende o contexto quando alguém chama{" "}
              <span className="mention">@Ace</span>.
            </p>

            <div className="hero-actions">
              <a
                className="btn inverse"
                href={ACE_META.inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Adicionar ao Fluxer
              </a>
              <a className="btn ghost-light" href={routeHref("commands")}>
                Explorar comandos
              </a>
            </div>

            <LiveStatus />
          </div>

          <HeroStage />
        </div>
      </section>

      <div className="hero-horizon" aria-hidden="true">
        <PixelMosaic seed={31} dark={dark} />
      </div>
    </>
  );
}

function ChatSection() {
  return (
    <section
      className="section chat-section"
      id="demonstracao"
      aria-labelledby="chat-title"
    >
      <div className="wrap">
        <div className="section-head split">
          <div>
            <span className="kicker">No chat</span>
            <h2 id="chat-title">A conversa já está no lugar certo.</h2>
          </div>
          <p className="section-lede">
            Mencione <span className="mention ink">@Ace</span>, responda uma
            mensagem dele ou mande uma DM. Ele lê o contexto do canal e devolve
            a resposta ali mesmo, sem painel separado.
          </p>
        </div>

        <ChatDemo />
      </div>
    </section>
  );
}

function FeatureCommands({ commands }: { readonly commands: readonly string[] }) {
  return (
    <div className="command-set">
      {commands.map((command) => (
        <code key={command}>{command}</code>
      ))}
    </div>
  );
}

function Features() {
  return (
    <section className="section features" id="recursos" aria-labelledby="features-title">
      <div className="wrap features-grid">
        <div className="features-intro">
          <span className="kicker">O que ele faz</span>
          <h2 id="features-title">Feito para o servidor inteiro.</h2>
          <p>
            Não é só um chatbot. O Ace cobre o que a comunidade precisa no dia a
            dia, do primeiro comando de moderação à conversa mais longa.
          </p>
          <a className="text-link" href={routeHref("commands")}>
            Ver os {ACE_COMMANDS.length} comandos
          </a>
          <div className="feature-figure" aria-hidden="true">
            <PixelMosaic seed={47} />
          </div>
        </div>

        <div className="feature-list">
          <article className="feature-row">
            <div className="feature-row-head">
              <span className="feature-tag">IA</span>
              <h3>Conversa com contexto, não com respostas prontas.</h3>
            </div>
            <div className="feature-row-body">
              <p>
                Menção, resposta ou DM. O Ace lê o canal, pesquisa quando
                precisa e devolve a resposta no formato certo: texto, gráfico ou
                arquivo.
              </p>
              <div className="feature-specimen specimen-chat">
                <span>
                  <b>@Ace</b> resume o que rolou hoje
                </span>
                <span className="specimen-reply">
                  Três pontos, com links e a origem de cada um.
                </span>
              </div>
            </div>
          </article>

          <article className="feature-row">
            <div className="feature-row-head">
              <span className="feature-tag">Moderação</span>
              <h3>O problema resolvido antes de virar assunto.</h3>
            </div>
            <div className="feature-row-body">
              <p>
                Silencie, tranque canais, limpe mensagens em lote e registre o
                motivo na hora. Sem caçar botão em painel enquanto o chat
                esquenta.
              </p>
              <FeatureCommands commands={FEATURE_COMMANDS.moderation} />
              <code className="command-example">
                a.timeout @usuario 10m flood
              </code>
            </div>
          </article>

          <article className="feature-row">
            <div className="feature-row-head">
              <span className="feature-tag">Identidade</span>
              <h3>Cargos, prefixo e emojis no lugar.</h3>
            </div>
            <div className="feature-row-body">
              <p>
                Cada servidor tem o seu jeito. O Ace acompanha: cargo automático
                para quem entra, prefixo próprio e backup completo de emojis e
                stickers.
              </p>
              <FeatureCommands commands={FEATURE_COMMANDS.identity} />
              <code className="command-example">
                a.autorole user @Membro
              </code>
            </div>
          </article>

          <article className="feature-row">
            <div className="feature-row-head">
              <span className="feature-tag">Código aberto</span>
              <h3>Sem caixa-preta. AGPL-3.0.</h3>
            </div>
            <div className="feature-row-body">
              <p>
                Todo o projeto está no GitHub, com documentação para rodar a sua
                própria instância. Você pode ler, contribuir e adaptar.
              </p>
              <div className="feature-links">
                <a
                  href={ACE_META.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub
                </a>
                <a href={routeHref("docs", "inicio")}>Guia de início</a>
                <a
                  href={ACE_META.licenseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {ACE_META.licenseName}
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

function FaqIcon() {
  return <span className="faq-icon" aria-hidden="true" />;
}

function Questions() {
  const latestRelease = CHANGELOG_RELEASES[0]!;

  return (
    <section className="section questions" id="duvidas" aria-labelledby="faq-title">
      <div className="wrap questions-grid">
        <div className="faq-block">
          <span className="kicker">Dúvidas</span>
          <h2 id="faq-title">Perguntas frequentes</h2>
          <div className="faq-list">
            {FAQ_ITEMS.map((faq) => (
              <details className="faq-item" key={faq.id}>
                <summary>
                  <span>{faq.question}</span>
                  <FaqIcon />
                </summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>

        <aside className="release-card" aria-labelledby="release-title">
          <div className="release-mosaic" aria-hidden="true">
            <PixelMosaic seed={61} />
          </div>
          <div className="release-content">
            <span className="kicker">Última versão</span>
            <div className="release-meta">
              <strong>{latestRelease.version}</strong>
              <span className="release-badge">
                {CHANNEL_LABEL[latestRelease.channel]}
              </span>
            </div>
            <time dateTime={latestRelease.date}>{latestRelease.date}</time>
            <h3 id="release-title">O que mudou</h3>
            <ul>
              {latestRelease.highlights.slice(0, 2).map((highlight) => (
                <li key={highlight}>{highlight}</li>
              ))}
            </ul>
            <a className="text-link" href={routeHref("changelog")}>
              Ler o changelog
            </a>
          </div>
        </aside>
      </div>
    </section>
  );
}

function FinalCta() {
  const dark = useHomeDark();

  return (
    <section className="cta" aria-labelledby="cta-title">
      <div className="cta-sky" aria-hidden="true">
        <HalftoneSky seed={73} mode="horizon" dark={dark} />
      </div>
      <div className="cta-glow" aria-hidden="true" />
      <div className="cta-veil" aria-hidden="true" />

      <div className="wrap cta-inner">
        <img
          className="cta-ace"
          src="./assets/expressions/ace-09-empolgado.png"
          alt=""
          width={512}
          height={512}
          loading="lazy"
        />
        <h2 id="cta-title">Dê céu ao seu servidor.</h2>
        <p>
          Adicione o Ace em menos de um minuto. Sem cadastro, sem painel e sem
          cobrança.
        </p>
        <div className="cta-actions">
          <a
            className="btn inverse"
            href={ACE_META.inviteUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Adicionar ao Fluxer
          </a>
          <a className="btn ghost-light" href={routeHref("docs", "inicio")}>
            Ler o guia
          </a>
        </div>
      </div>
    </section>
  );
}

export function HomePage() {
  return (
    <main id="conteudo" tabIndex={-1}>
      <Hero />
      <ChatSection />
      <Features />
      <Questions />
      <FinalCta />
    </main>
  );
}
