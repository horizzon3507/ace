import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ACE_COMMANDS, ACE_META } from "@/data/ace";
import { CHANGELOG_RELEASES, type ChangelogRelease } from "@/data/changelog";
import { routeHref } from "@/lib/router";
import { AceIdleSvg } from "./ace-studio";
import { ChatDemo } from "./chat-demo";
import { DitherBand } from "./dither-band";
import { HalftoneSky } from "./halftone-sky";
import { useHomeDark } from "./home-theme";
import { ArrowUpRightIcon } from "./icons";

type BandVariant = "fade-down" | "fade-up" | "ridge";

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

function HeroAce({ awake }: { readonly awake: boolean }) {
  const [blinkAt, setBlinkAt] = useState(0);
  const [excited, setExcited] = useState(false);
  const excitedTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (excitedTimerRef.current !== null) window.clearTimeout(excitedTimerRef.current);
  }, []);

  const poke = () => {
    setExcited(true);
    if (excitedTimerRef.current !== null) window.clearTimeout(excitedTimerRef.current);
    excitedTimerRef.current = window.setTimeout(() => {
      setExcited(false);
      setBlinkAt(performance.now());
      excitedTimerRef.current = null;
    }, 560);
  };

  return (
    <span
      className="hero-ace-wrap"
      aria-hidden="true"
      data-excited={excited ? "true" : "false"}
      onPointerEnter={(event) => {
        if (event.pointerType === "touch") return;
        setBlinkAt(performance.now());
      }}
      onClick={poke}
    >
      <span className="hero-ace">
        <AceIdleSvg
          size={96}
          expression={excited ? "empolgado" : "normal"}
          gazeMode={awake ? "mouse" : "auto"}
          blinkAt={blinkAt}
        />
      </span>
    </span>
  );
}

function Hero() {
  const dark = useHomeDark();
  const [awake, setAwake] = useState(false);
  const heroRef = useRef<HTMLElement | null>(null);
  const parallaxFrameRef = useRef<number | null>(null);
  const parallaxTargetRef = useRef({ x: 0, y: 0 });

  useEffect(() => () => {
    if (parallaxFrameRef.current !== null) {
      cancelAnimationFrame(parallaxFrameRef.current);
    }
  }, []);

  const setParallax = (x: number, y: number) => {
    const hero = heroRef.current;
    if (!hero) return;
    hero.style.setProperty("--hero-px", x.toFixed(3));
    hero.style.setProperty("--hero-py", y.toFixed(3));
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const hero = heroRef.current;
    if (!hero) return;
    const rect = hero.getBoundingClientRect();
    const x = Math.max(
      -1,
      Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1),
    );
    const y = Math.max(
      -1,
      Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1),
    );
    parallaxTargetRef.current = { x, y };
    if (parallaxFrameRef.current !== null) return;
    parallaxFrameRef.current = requestAnimationFrame(() => {
      parallaxFrameRef.current = null;
      setParallax(parallaxTargetRef.current.x, parallaxTargetRef.current.y);
    });
  };

  const resetParallax = () => {
    parallaxTargetRef.current = { x: 0, y: 0 };
    setParallax(0, 0);
  };

  return (
    <section
      ref={heroRef}
      className="hero"
      aria-labelledby="hero-title"
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") setAwake(true);
      }}
      onPointerLeave={() => {
        setAwake(false);
        resetParallax();
      }}
      onPointerMove={handlePointerMove}
    >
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
          <span className="hero-line hero-line-one">
            Um bot leve <HeroAce awake={awake} /> para
          </span>{" "}
          <span className="hero-line hero-line-two">o seu Fluxer.</span>
        </h1>

        <p className="hero-lede">
          Moderação, cargos, utilidades e um agente de IA para mencionar no
          chat. Sem painel separado para configurar.
        </p>

        <div className="hero-actions">
          <a
            className="pill pill-solid"
            href={ACE_META.inviteUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Adicionar ao Fluxer
          </a>
          <a className="pill pill-ghost" href={routeHref("commands")}>
            Explorar comandos <ArrowUpRightIcon />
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

function FeatureVisual({ children }: { readonly children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!("IntersectionObserver" in window)) {
      node.dataset.visible = "true";
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target instanceof HTMLElement) {
            entry.target.dataset.visible = entry.isIntersecting ? "true" : "false";
          }
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="feature-visual" data-visible="false" ref={ref}>
      {children}
    </div>
  );
}

function MentionSpecimen() {
  return (
    <div className="specimen specimen-conversation">
      <div className="spec-line spec-request">
        <span className="spec-author">Marina</span>
        <p>
          <span className="mention">@Ace</span> quanto é 15% de 240?
        </p>
      </div>
      <div className="spec-line spec-reply">
        <span className="spec-author">Ace</span>
        <p>15% de 240 é 36.</p>
      </div>
    </div>
  );
}

function ModerationSpecimen() {
  return (
    <div className="specimen specimen-command-demo">
      <code className="spec-command spec-request">
        <span className="code-fade">a.</span>timeout @Lucas 10m spam
      </code>
      <div className="spec-response spec-reply">
        <span className="spec-status-mark" aria-hidden="true" />
        <p>
          <b>Lucas</b> foi <b>silenciado</b> por <b>10 minutos</b>.
        </p>
      </div>
      <p className="spec-foot spec-detail">Motivo: spam</p>
    </div>
  );
}

function ChartSpecimen() {
  const bars = [
    { label: "Hollow Knight", pct: "48%", width: "100%", delay: "chart-delay-1" },
    { label: "Celeste", pct: "31%", width: "64.6%", delay: "chart-delay-2", soft: true },
    { label: "Hades", pct: "21%", width: "43.8%", delay: "chart-delay-3", soft: true },
  ];

  return (
    <div className="specimen specimen-chart-demo">
      <code className="spec-command spec-request">
        <span className="mention">@Ace</span> gráfico dos jogos mais votados
      </code>
      <div
        className="spec-chart spec-reply"
        role="img"
        aria-label="Gráfico de jogos mais votados: Hollow Knight 48%, Celeste 31%, Hades 21%."
      >
        {bars.map((bar) => (
          <div className="bar-row" key={bar.label}>
            <span className="bar-label">{bar.label}</span>
            <span className="bar-track">
              <span
                className={`bar-fill${bar.soft ? " soft" : ""} ${bar.delay}`}
                style={{ width: bar.width }}
              />
            </span>
            <span className="bar-pct">{bar.pct}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RolesSpecimen() {
  return (
    <div className="specimen specimen-roles">
      <code className="spec-command spec-request">
        <span className="code-fade">a.</span>novato @Novato 24h user
      </code>
      <div className="role-flow spec-reply" role="group" aria-label="Cargo temporário entregue na entrada e removido depois de 24 horas">
        <span className="role-chip role-chip-start">@Novato</span>
        <span className="role-event role-add">
          entrega
          <small>ao entrar</small>
        </span>
        <span className="role-duration">24h</span>
        <span className="role-event role-remove">
          remove
          <small>sozinho</small>
        </span>
      </div>
      <p className="spec-foot role-note">
        Para cargo permanente, <code>a.autorole user @Membro</code> fica ativo até alguém desligar.
      </p>
    </div>
  );
}

function EmojiSpecimen() {
  return (
    <div className="specimen specimen-emojis">
      <code className="spec-command spec-request">
        <span className="code-fade">a.</span>emojidump
      </code>
      <div className="file-card spec-reply">
        <span className="file-kind">zip</span>
        <span className="file-copy">
          <b>emojis-servidor.zip</b>
          <small>todos os emojis do servidor</small>
        </span>
      </div>
      <p className="spec-foot">
        <code>a.stickerdump</code> faz o mesmo com stickers em <code>stickers-servidor.zip</code>.
      </p>
    </div>
  );
}

function OssSpecimen() {
  return (
    <div className="specimen specimen-oss">
      <code className="spec-command spec-request">
        <span className="code-fade">a.</span>changelog v0.1.1-stable
      </code>
      <div className="release-card spec-reply">
        <span className="release-card-title">v0.1.1-stable · 13/11/2026</span>
        <p>
          Primeira versão estável do bot do Fluxer — dez comandos novos, listas paginadas por reação e deploy automático.
        </p>
      </div>
      <div className="oss-meta">
        <span className="oss-mark">AGPL-3.0</span>
        <span className="oss-repo">github.com/horizzon3507/ace</span>
      </div>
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
    body: "Menção, resposta ou DM. Ele entende pedidos rápidos, faz contas e devolve a resposta ali mesmo.",
    Visual: MentionSpecimen,
  },
  {
    tag: "Moderação",
    title: "Moderação no comando.",
    body: "Timeout com duração e motivo registrados na resposta. Sem caçar botão em painel.",
    Visual: ModerationSpecimen,
  },
  {
    tag: "Gráficos",
    title: "Resposta que vira imagem.",
    body: "Peça um gráfico com valores reais da conversa e receba a imagem pronta no Fluxer.",
    Visual: ChartSpecimen,
  },
  {
    tag: "Cargos",
    title: "Cargos no automático.",
    body: "a.novato entrega um cargo temporário que sai sozinho. Para cargos permanentes de entrada, use a.autorole.",
    Visual: RolesSpecimen,
  },
  {
    tag: "Emojis",
    title: "Emojis sem bagunça.",
    body: "a.emojidump empacota emojis e a.stickerdump empacota stickers, cada um em seu zip.",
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
              <FeatureVisual>
                <Visual />
              </FeatureVisual>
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
            className="pill pill-solid"
            href={ACE_META.inviteUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Adicionar ao Fluxer
          </a>
          <a
            className="pill pill-ghost"
            href={ACE_META.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Ver no GitHub <ArrowUpRightIcon />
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
