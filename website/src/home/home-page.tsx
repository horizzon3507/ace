import { useEffect, useRef, useState, type ReactNode } from "react";
import { ACE_COMMANDS, ACE_META } from "@/data/ace";
import { CHANGELOG_RELEASES, type ChangelogRelease } from "@/data/docs";
import { routeHref } from "@/lib/router";
import { ChatDemo } from "./chat-demo";
import { DitherBand } from "./dither-band";
import { ACE_MOODS } from "./expressions";
import { HalftoneSky } from "./halftone-sky";
import { useHomeDark } from "./home-theme";
import { PixelMosaic } from "./pixel-mosaic";

type BandVariant = "fade-down" | "fade-up" | "ridge";

function ArrowUpRightIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 10.5 10.5 3.5M10.5 3.5H4.75M10.5 3.5v5.75"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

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

function HeroAce() {
  const [index, setIndex] = useState(0);
  const [tipOpen, setTipOpen] = useState(false);
  const timer = useRef<number | null>(null);
  const mood = ACE_MOODS[index]!;

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const cycle = () => {
    setIndex((current) => (current + 1) % ACE_MOODS.length);
    setTipOpen(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setTipOpen(false), 1900);
  };

  return (
    <span className="hero-ace-wrap">
      <button
        type="button"
        className="hero-ace"
        onClick={cycle}
        aria-label={`Trocar a expressão do Ace. Expressão atual: ${mood.label}`}
      >
        <img
          src={mood.src}
          alt=""
          width={512}
          height={512}
          fetchPriority="high"
          draggable={false}
        />
      </button>
      <span
        className="hero-ace-tip"
        data-open={tipOpen ? "true" : "false"}
        aria-hidden="true"
      >
        {mood.label}
      </span>
    </span>
  );
}

function Hero() {
  const dark = useHomeDark();

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-sky" aria-hidden="true">
        <HalftoneSky
          seed={19}
          mode="field"
          dark={dark}
          className="hero-halftone"
        />
      </div>
      <div className="hero-scrim" aria-hidden="true" />

      <div className="wrap hero-inner">
        <h1 id="hero-title">
          Um bot leve <HeroAce /> para
          <span className="hero-line">o seu Fluxer.</span>
        </h1>

        <p className="hero-lede">
          Moderação, cargos e um agente de IA que entende o contexto. Tudo
          dentro do chat, sem painel separado.
        </p>

        <div className="hero-actions">
          <a
            className="pill pill-primary"
            href={ACE_META.inviteUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Adicionar ao Fluxer
          </a>
          <a className="pill pill-light" href={routeHref("commands")}>
            Explorar comandos
          </a>
        </div>
      </div>
    </section>
  );
}

function Band({
  variant = "fade-down",
  accent = false,
  compact = false,
}: {
  readonly variant?: BandVariant;
  readonly accent?: boolean;
  readonly compact?: boolean;
}) {
  const dark = useHomeDark();

  return (
    <div
      className={compact ? "band band-compact" : "band"}
      aria-hidden="true"
    >
      <div className="band-dots">
        <DitherBand dark={dark} variant={variant} accent={accent} tone="body" />
      </div>
      {!compact && <div className="band-hatch" />}
    </div>
  );
}

function ChapterHead({
  eyebrow,
  title,
  id,
  lede,
  link,
}: {
  readonly eyebrow: string;
  readonly title: string;
  readonly id: string;
  readonly lede: ReactNode;
  readonly link: { readonly label: string; readonly href: string };
}) {
  return (
    <header className="chapter-head">
      <div className="chapter-heading">
        <span className="eyebrow">{eyebrow}</span>
        <h2 id={id}>{title}</h2>
      </div>
      <div className="chapter-aside">
        <p>{lede}</p>
        <a className="text-link" href={link.href}>
          {link.label} <ArrowUpRightIcon />
        </a>
      </div>
    </header>
  );
}

function ChatSection() {
  return (
    <section
      className="chapter chat-chapter"
      id="demonstracao"
      aria-labelledby="chat-title"
    >
      <ChapterHead
        id="chat-title"
        eyebrow="No chat"
        title="A conversa já está no lugar certo."
        lede={
          <>
            Mencione <span className="mention">@Ace</span>, responda uma mensagem
            dele ou mande uma DM. Ele lê o contexto do canal e devolve a resposta
            ali mesmo.
          </>
        }
        link={{ label: "Conhecer o agente", href: routeHref("agent") }}
      />

      <ChatDemo />
    </section>
  );
}

function MentionSpecimen() {
  return (
    <div className="specimen specimen-mention">
      <div className="mention-line">
        <span className="mention-user">Marina</span>
        <span>
          <span className="mention">@Ace</span> resume o #projetos de hoje
        </span>
      </div>
      <div className="mention-reply">
        <span className="mention-reply-mark" aria-hidden="true" />
        Três pontos, com links e responsáveis.
      </div>
    </div>
  );
}

function ModerationSpecimen() {
  return (
    <div className="specimen specimen-code">
      <code>
        <span className="code-fade">a.</span>timeout @usuario 10m flood
      </code>
      <span className="specimen-status">
        <span aria-hidden="true" />
        Silenciado por 10 minutos
      </span>
    </div>
  );
}

function ChartSpecimen() {
  const bars = [
    { label: "Hollow Knight", pct: "48%", width: "100%" },
    { label: "Celeste", pct: "31%", width: "65%", soft: true },
    { label: "Hades", pct: "21%", width: "44%", soft: true },
  ];

  return (
    <div
      className="specimen specimen-bars"
      role="img"
      aria-label="Gráfico de jogos mais votados: Hollow Knight 48%, Celeste 31%, Hades 21%."
    >
      {bars.map((bar) => (
        <div className="bar-row" key={bar.label}>
          <span className="bar-label">{bar.label}</span>
          <span className="bar-track">
            <span
              className={bar.soft ? "bar-fill soft" : "bar-fill"}
              style={{ width: bar.width }}
            />
          </span>
          <span className="bar-pct">{bar.pct}</span>
        </div>
      ))}
    </div>
  );
}

function RolesSpecimen() {
  return (
    <div className="specimen specimen-roles">
      <span className="role-chip">@Membro</span>
      <span className="role-link" aria-hidden="true" />
      <span className="role-note">ao entrar</span>
      <span className="role-link" aria-hidden="true" />
      <span className="role-chip">@Novato · 24h</span>
    </div>
  );
}

function EmojiSpecimen() {
  const dark = useHomeDark();

  return (
    <div className="specimen specimen-emojis">
      <div className="specimen-mosaic" aria-hidden="true">
        <PixelMosaic seed={29} dark={dark} variant="specimen" />
      </div>
      <span className="specimen-file">
        <code>a.emojidump</code> <span>emojis.zip</span>
      </span>
    </div>
  );
}

function OssSpecimen() {
  return (
    <div className="specimen specimen-oss">
      <span className="oss-mark">AGPL-3.0</span>
      <span className="oss-repo">github.com/horizzon3507/ace</span>
    </div>
  );
}

const FEATURES: readonly {
  readonly tag: string;
  readonly title: string;
  readonly body: string;
  readonly Visual: () => ReactNode;
  readonly link?: { readonly label: string; readonly href: string };
}[] = [
  {
    tag: "IA",
    title: "Conversa com contexto.",
    body: "Menção, resposta ou DM. Ele lê o canal, pesquisa quando precisa e devolve a resposta ali mesmo.",
    Visual: MentionSpecimen,
  },
  {
    tag: "Moderação",
    title: "Moderação no comando.",
    body: "Timeout, lock, limpeza em lote e motivo registrado na hora. Sem caçar botão em painel.",
    Visual: ModerationSpecimen,
  },
  {
    tag: "Gráficos",
    title: "Resposta que vira imagem.",
    body: "Gráfico, diagrama ou arquivo pronto na própria conversa, sem sair do Fluxer.",
    Visual: ChartSpecimen,
  },
  {
    tag: "Cargos",
    title: "Cargos no automático.",
    body: "Cargo na entrada, cargo temporário para novatos e prefixo próprio por servidor.",
    Visual: RolesSpecimen,
  },
  {
    tag: "Emojis",
    title: "Emojis sem bagunça.",
    body: "Lista paginada, backup de emojis e stickers em zip com um comando só.",
    Visual: EmojiSpecimen,
  },
  {
    tag: "Código aberto",
    title: "Sem caixa-preta.",
    body: "Todo o projeto no GitHub, sob AGPL-3.0, com documentação para rodar a sua instância.",
    Visual: OssSpecimen,
    link: { label: "Ver no GitHub", href: ACE_META.repoUrl },
  },
];

function Features() {
  return (
    <section
      className="chapter features-chapter"
      id="recursos"
      aria-labelledby="features-title"
    >
      <ChapterHead
        id="features-title"
        eyebrow="Recursos"
        title="Feito para o dia a dia do servidor."
        lede="Comandos curtos para resolver o que aparece no chat e uma IA que acompanha a conversa quando o assunto cresce."
        link={{
          label: `Ver todos os ${ACE_COMMANDS.length} comandos`,
          href: routeHref("commands"),
        }}
      />

      <div className="feature-grid">
        {FEATURES.map((feature) => {
          const Visual = feature.Visual;
          return (
            <article className="feature-cell" key={feature.title}>
              <div className="feature-visual">
                <Visual />
              </div>
              <span className="feature-tag">{feature.tag}</span>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
              {feature.link && (
                <a
                  className="text-link feature-link"
                  href={feature.link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {feature.link.label} <ArrowUpRightIcon />
                </a>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Questions() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]!.id);

  return (
    <section
      className="chapter questions-chapter"
      id="duvidas"
      aria-labelledby="questions-title"
    >
      <div className="questions-cols">
        <div className="release-block">
          <header className="block-head">
            <span className="eyebrow">Novidades</span>
            <h2 id="questions-title">O que mudou por último.</h2>
          </header>

          <div className="release-list">
            {CHANGELOG_RELEASES.slice(0, 4).map((release) => (
              <a
                className="release-row"
                key={release.version}
                href={routeHref("changelog")}
              >
                <span className="release-version">{release.version}</span>
                <span className="release-summary">{release.summary}</span>
                <span className="release-meta">
                  <span className="release-channel">
                    {CHANNEL_LABEL[release.channel]}
                  </span>
                  <time dateTime={release.date}>{release.date}</time>
                </span>
              </a>
            ))}
          </div>

          <a className="text-link block-link" href={routeHref("changelog")}>
            Ver o changelog <ArrowUpRightIcon />
          </a>
        </div>

        <div className="faq-block">
          <header className="block-head">
            <span className="eyebrow">Perguntas</span>
            <h2>Antes de adicionar.</h2>
          </header>

          <div className="faq-list">
            {FAQ_ITEMS.map((faq) => {
              const isOpen = openId === faq.id;
              const panelId = `faq-panel-${faq.id}`;
              const triggerId = `faq-trigger-${faq.id}`;

              return (
                <div
                  className="faq-item"
                  key={faq.id}
                  data-open={isOpen ? "true" : "false"}
                >
                  <button
                    id={triggerId}
                    type="button"
                    className="faq-trigger"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() =>
                      setOpenId((current) =>
                        current === faq.id ? null : faq.id,
                      )
                    }
                  >
                    <span>{faq.question}</span>
                    <span className="faq-plus" aria-hidden="true" />
                  </button>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    className="faq-panel"
                    aria-hidden={!isOpen}
                  >
                    <div className="faq-panel-inner">
                      <p>{faq.answer}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  const dark = useHomeDark();

  return (
    <section className="cta-band" aria-labelledby="cta-title">
      <div className="cta-sky" aria-hidden="true">
        <HalftoneSky seed={73} mode="horizon" dark={dark} />
      </div>

      <div className="wrap cta-inner">
        <h2 id="cta-title">Coloque o Ace no seu servidor.</h2>
        <p>
          Entra no servidor em segundos. Gratuito, aberto e pronto para
          responder no chat.
        </p>
        <div className="cta-actions">
          <a
            className="pill pill-primary"
            href={ACE_META.inviteUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Adicionar ao Fluxer
          </a>
          <a
            className="pill pill-light"
            href={ACE_META.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ver no GitHub
          </a>
        </div>
      </div>

      <div className="cta-foot" aria-hidden="true">
        <DitherBand dark={dark} variant="fade-down" accent />
      </div>
    </section>
  );
}

export function HomePage() {
  return (
    <main id="conteudo" tabIndex={-1}>
      <Hero />
      <div className="rails">
        <Band variant="fade-down" accent />
        <ChatSection />
        <Band variant="ridge" compact />
        <Features />
        <Band variant="ridge" compact />
        <Questions />
      </div>
      <FinalCta />
    </main>
  );
}
