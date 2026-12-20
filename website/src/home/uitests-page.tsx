import { useState, type CSSProperties } from "react";
import "./pages.css";
import "./shared-page.css";
import { aceBrandHex } from "@/brand/ace-brand";
import {
  AceButton,
  AceCard,
  AceCardText,
  AceCardTitle,
  AceChip,
  AceField,
  AceSwitch,
} from "@/brand/ace-ui";
import { ACE_META } from "@/data/ace";
import { AceIdleSvg, AceStudioSvg } from "./ace-studio";
import { AceStudioPanel } from "./ace-studio-panel";
import { DitherBand } from "./dither-band";
import { ArrowUpRightIcon } from "./icons";
import "./uitests.css";

const HUES: readonly {
  readonly id: string;
  readonly label: string;
  readonly role: string;
  readonly dot: string;
  readonly hex: string;
}[] = [
  { id: "ace", label: "Ace Blue", role: "Personagem", dot: "var(--ace-blue)", hex: aceBrandHex.blue },
  { id: "electric", label: "Elétrico", role: "Interface", dot: "var(--ace-electric)", hex: aceBrandHex.electric },
];

type Primitive = {
  readonly name: string;
  readonly token: string;
  readonly hex: string;
  readonly bot: string;
  readonly use: string;
  readonly layer: "Principal" | "Interface" | "Específica";
};

const PRIMITIVES: readonly Primitive[] = [
  { name: "Ace Blue", token: "--ace-blue", hex: aceBrandHex.blue, bot: "brand.primary", use: "Personagem: esfera, bot, embeds, arte, motion e vídeo.", layer: "Principal" },
  { name: "Ace Blue Deep", token: "--ace-blue-deep", hex: aceBrandHex.blueDeep, bot: "brand.primaryDeep", use: "Detalhe e contraste do azul.", layer: "Principal" },
  { name: "Ace Blue Light", token: "--ace-blue-light", hex: aceBrandHex.blueLight, bot: "brand.primaryLight", use: "Apoio e detalhes claros.", layer: "Principal" },
  { name: "Ink", token: "--ace-ink", hex: aceBrandHex.ink, bot: "brand.background", use: "Fundo escuro e texto.", layer: "Principal" },
  { name: "Ace Eye", token: "--ace-eye", hex: aceBrandHex.eye, bot: "brand.eyes", use: "Olhos do Ace, sempre.", layer: "Principal" },
  { name: "White", token: "--ace-white", hex: aceBrandHex.white, bot: "—", use: "Branco de complemento (superfície).", layer: "Principal" },
  { name: "Online", token: "--ace-online", hex: aceBrandHex.online, bot: "brand.online", use: "Específica: estado online.", layer: "Específica" },
  { name: "Online Text", token: "--ace-online-text", hex: aceBrandHex.onlineText, bot: "brand.onlineText", use: "Específica: texto “online” no claro.", layer: "Específica" },
  { name: "Error", token: "--ace-error", hex: aceBrandHex.error, bot: "brand.error", use: "Específica: erro (olhos em X).", layer: "Específica" },
  { name: "Unstable", token: "--ace-unstable", hex: aceBrandHex.unstable, bot: "brand.unstable", use: "Específica: instável (traços).", layer: "Específica" },
  { name: "Canary Electric", token: "--ace-canary", hex: aceBrandHex.canary, bot: "brand.canary", use: "Esfera do novo Ace Canary.", layer: "Específica" },
  { name: "Canary Deep", token: "--ace-canary-deep", hex: aceBrandHex.canaryDeep, bot: "—", use: "Detalhe do canary.", layer: "Específica" },
  { name: "Canary Light", token: "--ace-canary-light", hex: aceBrandHex.canaryLight, bot: "—", use: "Apoio do canary.", layer: "Específica" },
  { name: "Electric", token: "--ace-electric", hex: aceBrandHex.electric, bot: "brand.canary (variante)", use: "Interface: acento de ação; também identifica o novo Canary.", layer: "Interface" },
];

type Role = {
  readonly role: string;
  readonly light: string;
  readonly dark: string;
  readonly use: string;
};

const ROLES: readonly Role[] = [
  { role: "--ace-accent", light: "Electric", dark: "#2b78ff", use: "Ação da UI do site/docs/dashboard." },
  { role: "--ace-accent-hover", light: "#0e4cd8", dark: "#4a8dff", use: "Hover." },
  { role: "--ace-accent-active", light: "#0c41b8", dark: "Electric", use: "Pressed." },
  { role: "--ace-accent-wash", light: "#e3edff", dark: "#0c1e42", use: "Seleção e destaque suave." },
  { role: "--ace-accent-line", light: "#134dd1", dark: "#2b78ff", use: "Foco e contorno." },
  { role: "--ace-on-accent", light: "#ffffff", dark: "#0f0f0d", use: "Texto sobre o acento." },
];

function Section({
  index,
  kicker,
  title,
  lede,
  children,
  id,
}: {
  readonly index?: string;
  readonly kicker: string;
  readonly title: string;
  readonly lede?: string;
  readonly children: React.ReactNode;
  readonly id?: string;
}) {
  const anchorId = id ?? `uit-${kicker.replace(/\s+/g, "-")}`;
  const headingId = `${anchorId}-title`;
  return (
    <section className="uit-section" id={anchorId} aria-labelledby={headingId}>
      <p className="uit-kicker">
        {index && <span className="uit-kicker-index">{index}</span>}
        {kicker}
      </p>
      <h2 id={headingId} className="uit-title">
        {title}
      </h2>
      {lede && <p className="uit-lede">{lede}</p>}
      {children}
    </section>
  );
}

function AceStudioSection() {
  return (
    <Section index="A" kicker="Estúdio" title="Estúdio do Ace">
      <AceStudioPanel />
    </Section>
  );
}

function SiteSurfaceDemo({
  events,
  setEvents,
  chips,
  setChips,
}: {
  readonly events: boolean;
  readonly setEvents: (v: boolean) => void;
  readonly chips: Record<string, boolean>;
  readonly setChips: (updater: (c: Record<string, boolean>) => Record<string, boolean>) => void;
}) {
  return (
    <div className="uit-site-trilhos">
      <div className="uit-site-col">
      <div className="uit-trilho uit-trilho-editorial">
        <p className="uit-pane-label">Editorial</p>
        <p className="uit-note" style={{ marginTop: 0 }}>
          Electric (<code>--ace-accent</code>); dither/halftone permitido. O Ace continua Ace Blue.
        </p>
        <div className="uit-row">
          <AceButton variant="primary">Salvar alterações</AceButton>
          <AceButton variant="solid">Entrar com Fluxer</AceButton>
          <AceButton variant="outline">Atualizar</AceButton>
          <AceButton variant="ghost">Voltar</AceButton>
          <AceButton variant="danger" size="sm">Banir</AceButton>
        </div>
        <div className="uit-row">
          <AceChip indicator="glyph" pressed={chips.mod} onPressedChange={(v) => setChips((c) => ({ ...c, mod: v }))}>
            Moderação
          </AceChip>
          <AceChip indicator="glyph" pressed={chips.ia} onPressedChange={(v) => setChips((c) => ({ ...c, ia: v }))}>
            Agente de IA
          </AceChip>
          <span className="uit-row" style={{ gap: 8 }}>
            <AceSwitch checked={events} onCheckedChange={setEvents} label="Eventos do servidor" />
            <span>Eventos {events ? "ligados" : "desligados"}</span>
          </span>
        </div>
        <AceField
          label="Prefixo do servidor"
          placeholder={ACE_META.defaultPrefix}
          hint="Um a três caracteres. Padrão: a."
        />
        <AceCard variant="raised">
          <AceCardTitle>Card de placeholder</AceCardTitle>
          <AceCardText>
            Flat com borda e raio 14px, igual ao painel do dashboard. Substitui aqui o conteúdo que quer validar.
          </AceCardText>
        </AceCard>
        <div className="cmds-chips" role="group" aria-label="Categoria (placeholder)">
          <button
            type="button"
            className="cmds-chip"
            aria-pressed={chips.mod}
            onClick={() => setChips((c) => ({ ...c, mod: !c.mod }))}
          >
            Moderação
          </button>
          <button
            type="button"
            className="cmds-chip"
            aria-pressed={chips.ia}
            onClick={() => setChips((c) => ({ ...c, ia: !c.ia }))}
          >
            Agente de IA
          </button>
          <button type="button" className="cmds-clear">
            Limpar filtros
          </button>
        </div>
        <label className="cmds-search">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="m10.5 10.5 2.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input type="search" placeholder="a.kick, moderação, permissão" aria-label="Buscar comando" />
        </label>
      </div>
      <div className="uit-embed-block">
        <p className="uit-pane-label">Embed do bot</p>
        <div className="uit-embed" style={{ "--embed-accent": aceBrandHex.blue } as CSSProperties}>
          <span className="uit-embed-author">
            <AceIdleSvg size={20} decorative />
            Ace <span className="uit-note" style={{ margin: 0 }}>· agora</span>
          </span>
          <strong>Comando executado</strong>
          <span style={{ color: "var(--ink-2)", fontSize: 14 }}>
            {ACE_META.defaultPrefix}kick @usuario
          </span>
        </div>
      </div>
      </div>

      <div className="uit-trilho uit-trilho-hero">
        <p className="uit-pane-label">Hero editorial</p>
        <p className="uit-note" style={{ marginTop: 0 }}>
          Halftone/dither, gradiente e Electric. Páginas técnicas ficam limpas.
        </p>
        <div className="uit-dither" aria-hidden="true">
          <DitherBand dark accent variant="ridge" tone="body" />
        </div>
        <div className="uit-row uit-dark-stage">
          <a className="pill pill-solid" href={ACE_META.inviteUrl} target="_blank" rel="noopener noreferrer">
            Adicionar ao Fluxer
          </a>
          <a className="pill pill-ghost" href="#/comandos">
            Explorar comandos <ArrowUpRightIcon />
          </a>
        </div>
        <div className="uit-row uit-hero-row">
          <a className="nav-invite" href={ACE_META.inviteUrl} target="_blank" rel="noopener noreferrer">
            Adicionar ao Fluxer
          </a>
        </div>
        <AceCard variant="accent">
          <AceCardTitle>Um card em destaque</AceCardTitle>
          <AceCardText>O glow como acento único: ação primária ou cartão em destaque.</AceCardText>
        </AceCard>
      </div>
    </div>
  );
}

export function UiTestsPage() {
  const [events, setEvents] = useState(true);
  const [chips, setChips] = useState<Record<string, boolean>>({ mod: true, ia: false });

  return (
    <main id="conteudo" className="uitests" tabIndex={-1}>
      <div className="uit-wrap">
        <header className="uit-hero">
          <p className="uit-kicker">
            <span className="uit-kicker-index">00</span> Brandkit do Ace
          </p>
          <h1 className="uit-hero-title">Uma marca, duas superfícies.</h1>
          <div className="uit-hero-grid">
            <div className="uit-hero-stage">
              <AceStudioSvg
                expression="normal"
                color={aceBrandHex.blue}
                gazeMode="auto"
                gaze={[0, 0]}
                pose="ass"
                blink
                breathe
                size={260}
              />
            </div>
            <div className="uit-hero-hues">
              <p className="uit-pane-label">Os dois principais</p>
              <div className="uit-hues">
                {HUES.map((h) => (
                  <div key={h.id} className="uit-hue">
                    <span className="uit-dot" style={{ background: h.dot }} aria-hidden="true" />
                    <span className="uit-hue-text">
                      <span>
                        {h.label} <span className="uit-swatch-hex">{h.hex}</span>
                      </span>
                      <small>{h.role}</small>
                    </span>
                  </div>
                ))}
              </div>
              <nav className="uit-index" aria-label="Índice do brandkit">
                {([
                  ["uit-nucleo", "01 Núcleo"],
                  ["uit-superficie-site", "02 Site"],
                  ["uit-sistema", "03 Sistema"],
                  ["uit-estudio", "Estúdio"],
                ] as const).map(([target, label]) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => {
                      document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            </div>
          </div>
        </header>

        <Section
          id="uit-nucleo"
          index="01"
          kicker="Núcleo"
          title="Primitivas, papéis e o espelho do bot"
        >
          <div className="uit-table-wrap">
            <table className="uit-table" aria-label="Primitivas do kit, tokens CSS e espelho numérico do bot">
              <thead>
                <tr>
                  <th scope="col">Cor</th>
                  <th scope="col">Token CSS</th>
                  <th scope="col">Hex</th>
                  <th scope="col">Bot (src/brand.ts)</th>
                  <th scope="col">Uso</th>
                  <th scope="col">Camada</th>
                </tr>
              </thead>
              <tbody>
                {PRIMITIVES.map((p) => (
                  <tr key={p.token}>
                    <td>
                      <span className="uit-cell-swatch" style={{ background: p.hex }} aria-hidden="true" />
                      <span className="uit-cell-name">{p.name}</span>
                    </td>
                    <td>
                      <code>{p.token}</code>
                    </td>
                    <td>
                      <code>{p.hex}</code>
                    </td>
                    <td>
                      <code>{p.bot}</code>
                    </td>
                    <td>{p.use}</td>
                    <td>
                      <span className="uit-layer" data-layer={p.layer === "Específica" ? "especifica" : p.layer === "Interface" ? "interface" : "principal"}>
                        {p.layer}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="uit-subhead">Papéis semânticos — claro / escuro</h3>
          <div className="uit-table-wrap">
            <table className="uit-table">
              <thead>
                <tr>
                  <th scope="col">Papel</th>
                  <th scope="col">Claro</th>
                  <th scope="col">Escuro</th>
                  <th scope="col">Uso</th>
                </tr>
              </thead>
              <tbody>
                {ROLES.map((r) => (
                  <tr key={r.role}>
                    <td>
                      <code>{r.role}</code>
                    </td>
                    <td>{r.light}</td>
                    <td>{r.dark}</td>
                    <td>{r.use}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section
          id="uit-superficie-site"
          index="02"
          kicker="Superfície Site"
          title="A UI no Electric; o Ace, intacto"
        >
          <SiteSurfaceDemo events={events} setEvents={setEvents} chips={chips} setChips={setChips} />
        </Section>

        <Section
          id="uit-sistema"
          index="03"
          kicker="Sistema e regras"
          title="Tipo e regras"
        >
          <div className="uit-type-spec">
            <div className="uit-type-row">
              <span className="uit-pane-label">Sans — <code>--ace-font-sans</code></span>
              <p className="uit-type-sans">Geist Variable — texto, títulos e UI.</p>
            </div>
            <div className="uit-type-row">
              <span className="uit-pane-label">Mono — <code>--ace-font-mono</code></span>
              <p className="uit-type-mono">Geist Mono — tokens, hex, código e rótulos de sistema.</p>
            </div>
          </div>

          <div className="uit-rules">
            <div className="uit-rule" data-kind="nunca">
              <h3>Nunca</h3>
              <ul>
                <li>Canary, Online, Error ou Unstable como protagonistas ou padrão.</li>
                <li>Dither/halftone em página técnica.</li>
                <li>Hex novo fora das primitivas.</li>
                <li>Olhos que não sejam Ace Eye.</li>
                <li>Electric na esfera.</li>
              </ul>
            </div>
            <div className="uit-rule" data-kind="sempre">
              <h3>Sempre</h3>
              <ul>
                <li>UI = Electric (<code>--ace-accent</code>) no site, docs, dashboard e componentes.</li>
                <li>Personagem = Ace Blue (<code>--ace-blue</code> / <code>brand.primary</code>).</li>
                <li>Bot consome <code>src/brand.ts</code>; site consome o token.</li>
                <li>Estado por esfera, expressão por evento.</li>
                <li>Foco visível em todo interativo.</li>
              </ul>
            </div>
          </div>
        </Section>

        <div id="uit-estudio">
          <AceStudioSection />
        </div>
      </div>
    </main>
  );
}
