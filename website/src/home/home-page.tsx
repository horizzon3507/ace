import {
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ACE_META } from "@/data/ace";
import { ACE_COMMANDS } from "@/data/commands";
import { CHANGELOG_RELEASES, type ChangelogRelease } from "@/data/changelog";
import { routeHref } from "@/lib/router";
import { AceIdleSvg } from "./ace-studio";
import { ChatDemo } from "./chat-demo";
import { DitherBand } from "./dither-band";
import type { FeatureName } from "./feature-scenes";
import { HalftoneSky } from "./halftone-sky";
import { HomeHeroRef } from "./home-shell";
import { useHomeDark } from "./home-theme";
import { ArrowUpRightIcon } from "./icons";
import { useReveal } from "./use-reveal";
import "./home.css";
import "./shared-page.css";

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
    question: "Posso ver como o projeto funciona?",
    answer:
      "Todo o código do Ace está aberto no GitHub sob AGPL-3.0. Você pode explorar o código ou rodar a sua própria versão seguindo a documentação.",
  },
];

const CHANNEL_LABEL: Record<ChangelogRelease["channel"], string> = {
  alpha: "alpha",
  beta: "beta",
  stable: "estável",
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
  const heroRef = useContext(HomeHeroRef);
  const dark = useHomeDark();
  const [awake, setAwake] = useState(false);

  return (
    <section
      ref={heroRef}
      className="hero"
      aria-labelledby="hero-title"
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") setAwake(true);
      }}
      onPointerLeave={() => setAwake(false)}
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
            Leve o seu servidor
          </span>{" "}
          <span className="hero-line hero-line-two">para as <span className="hero-ending">alturas.<HeroAce awake={awake} /></span></span>
        </h1>

        <p className="hero-lede">
          Uma aplicação segura, divertida, intuitiva e agêntica para a sua comunidade!
        </p>

        <div className="hero-actions">
          <a
            className="pill pill-solid"
            href={routeHref("dashboard")}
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
  revealKey,
  variant = "fade-down",
  accent = false,
  compact = false,
}: {
  readonly revealKey: string;
  readonly variant?: BandVariant;
  readonly accent?: boolean;
  readonly compact?: boolean;
}) {
  const dark = useHomeDark();
  const ref = useReveal<HTMLDivElement>(revealKey);

  return (
    <div
      className={compact ? "band band-compact" : "band"}
      aria-hidden="true"
      ref={ref}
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
  const ref = useReveal<HTMLElement>(id);

  return (
    <header className="chapter-head" ref={ref}>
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
  const demoRef = useReveal<HTMLDivElement>("chat-demo");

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

      <div className="chat-reveal" ref={demoRef}>
        <ChatDemo />
      </div>
    </section>
  );
}

const FEATURES: readonly {
  readonly image: FeatureName;
  readonly title: string;
  readonly body: string;
  readonly link?: { readonly label: string; readonly href: string };
}[] = [
  {
    image: "chat",
    title: "Agente de IA",
    body: "Mencione o Ace no chat ou mande uma DM. Ele usa o contexto da conversa para responder.",
  },
  {
    image: "moderation",
    title: "Moderação",
    body: "Silencie um membro por tempo determinado. O Ace confirma a duração e o motivo no chat.",
  },
  {
    image: "charts",
    title: "Gráficos",
    body: "Peça um gráfico com os números da conversa e receba a imagem no próprio canal.",
  },
  {
    image: "roles",
    title: "Cargos automáticos",
    body: "Defina um cargo para quem entrar no servidor e escolha por quanto tempo ele vale.",
  },
  {
    image: "emoji",
    title: "Emojis e stickers",
    body: "Baixe os emojis ou stickers do servidor em ZIP com a.emojidump ou a.stickerdump.",
  },
  {
    image: "code",
    title: "Código aberto",
    body: "Consulte o código do Ace e o guia para rodar sua própria instância sob a licença AGPL-3.0.",
    link: { label: "Ver no GitHub", href: ACE_META.repoUrl },
  },
];

type Feature = (typeof FEATURES)[number];

function FeatureCell({ feature }: { readonly feature: Feature }) {
  const ref = useReveal<HTMLElement>(feature.image);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    if (!node || !window.IntersectionObserver || ref.current?.dataset.reveal === "seen") return;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const image = node.nextElementSibling;
    if (!(image instanceof HTMLImageElement)) return;
    let dispose: (() => void) | undefined;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void Promise.all([import("./feature-motion"), image.decode()]).then(([{ playFeature }]) => {
        if (active && motion.matches && !dispose && ref.current?.dataset.reveal !== "seen") {
          dispose = playFeature(node, feature.image, image);
        }
      }).catch(() => {
        // @preserve Keep the WebP illustration if the optional 3D chunk is unavailable.
      }).finally(() => {
        delete node.dataset.loading;
      });
    }, { rootMargin: "360px 0px" });
    const sync = () => {
      if (motion.matches && ref.current?.dataset.reveal !== "seen") {
        node.dataset.loading = "true";
        observer.observe(node);
      } else {
        delete node.dataset.loading;
        observer.disconnect();
        dispose?.();
        dispose = undefined;
      }
    };
    sync();
    motion.addEventListener("change", sync);
    return () => {
      active = false;
      delete node.dataset.loading;
      observer.disconnect();
      motion.removeEventListener("change", sync);
      dispose?.();
    };
  }, [feature.image, ref]);

  return (
    <article className="feature-cell" ref={ref}>
      <div className="feature-visual">
        <canvas ref={canvas} width={512} height={512} aria-hidden="true" />
        <img
          src={`/assets/features/${feature.image}.webp`}
          alt=""
          width={512}
          height={512}
          loading="lazy"
          decoding="async"
        />
        {feature.image === "chat" && (
          <img className="feature-spark" src="/assets/features/chat.webp" alt="" width={512} height={512} loading="lazy" />
        )}
      </div>
      <h3 className="feature-cell-title">{feature.title}</h3>
      <p className="feature-cell-body">{feature.body}</p>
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
}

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
        {FEATURES.map((feature) => (
          <FeatureCell feature={feature} key={feature.title} />
        ))}
      </div>
    </section>
  );
}

function Questions() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]!.id);
  const releaseRef = useReveal<HTMLDivElement>("releases");
  const faqRef = useReveal<HTMLDivElement>("faq");

  return (
    <section
      className="chapter questions-chapter"
      id="duvidas"
      aria-labelledby="questions-title"
    >
      <div className="questions-cols">
        <div className="release-block" ref={releaseRef}>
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

        <div className="faq-block" ref={faqRef}>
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
  const ref = useReveal<HTMLElement>("cta");

  return (
    <section className="cta-band" aria-labelledby="cta-title" ref={ref}>
      <div className="cta-sky" aria-hidden="true">
        <HalftoneSky seed={73} mode="horizon" dark={dark} />
      </div>

      <div className="wrap cta-inner">
        <h2 id="cta-title">Coloque o Ace no seu servidor.</h2>
        <p>
          Entra no servidor em segundos. Seguro, intuitivo, divertido e
          agêntico!
        </p>
        <div className="cta-actions">
          <a
            className="pill pill-solid"
            href={routeHref("dashboard")}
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

export function HomePage({ anchor = "" }: { readonly anchor?: string }) {
  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ behavior: "auto", block: "start" });
  }, [anchor]);

  return (
    <main id="conteudo" tabIndex={-1}>
      <Hero />
      <div className="rails">
        <ChatSection />
        <Band revealKey="band-features" variant="ridge" compact />
        <Features />
        <Band revealKey="band-questions" variant="ridge" compact />
        <Questions />
      </div>
      <FinalCta />
    </main>
  );
}
