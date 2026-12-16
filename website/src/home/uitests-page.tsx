import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { aceBrandHex } from "@/brand/ace-brand";
import {
  AceBadge,
  AceButton,
  AceCard,
  AceCardText,
  AceCardTitle,
  AceChip,
  AceField,
  AceSwitch,
} from "@/brand/ace-ui";
import { ACE_META } from "@/data/ace";
import {
  ACE_EXPRESSION_IDS,
  ACE_EXPRESSION_LABEL,
  ACE_EXPRESSION_USAGE,
  ACE_STUDIO_STATES,
  ACE_STUDIO_STATE_LABEL,
  ACE_STUDIO_STATE_USAGE,
  AceStudioSvg,
  type AceExpressionId,
  type AceGazeMode,
  type AcePoseId,
  type AceStageBgId,
  type AceStudioState,
} from "./ace-studio";
import { ArrowUpRightIcon } from "./icons";
import "@/brand/ace-ui.css";
import {
  ACE_OPEN_DEFINITION,
  ACE_OPEN_STATE_LABEL,
  ACE_OPEN_STATE_USAGE,
  ACE_OPEN_STATES,
  AceOpenSvg,
  type AceOpenMood,
  type AceOpenState,
} from "./ace-open-studio";
import "./uitests.css";

/* Ace Brandkit — uma marca, duas superfícies.
   00 Tese · 01 Núcleo (primitivas + papéis + espelho do bot) · 02 O Ace (spec)
   Bot (open) · 03 Superfície Bot · 04 Superfície Site
   05 Sistema e regras · Apêndice: Estúdio interativo.
   Fonte única: ace-brand.css / ace-brand.ts; o bot lê o espelho em src/brand.ts. */

type Hue = "ace" | "canary" | "electric";

const HUES: readonly {
  readonly id: Hue;
  readonly label: string;
  readonly role: string;
  readonly dot: string;
  readonly hex: string;
}[] = [
  { id: "ace", label: "Ace Blue", role: "Personagem — a esfera do Ace, sempre", dot: "var(--ace-blue)", hex: aceBrandHex.blue },
  { id: "canary", label: "Canary", role: "Canal — nunca padrão", dot: "var(--ace-canary)", hex: aceBrandHex.canary },
  { id: "electric", label: "Elétrico", role: "UI — botões, foco e ação (o azul do hero)", dot: "var(--ace-electric)", hex: aceBrandHex.electric },
];

type Primitive = {
  readonly name: string;
  readonly token: string;
  readonly hex: string;
  readonly bot: string; // espelho em src/brand.ts (brand.*)
  readonly use: string;
  readonly layer: "Núcleo" | "Canal" | "Expressiva";
};

const PRIMITIVES: readonly Primitive[] = [
  { name: "Ace Blue", token: "--ace-blue", hex: aceBrandHex.blue, bot: "brand.primary", use: "Esfera do Ace e ação primária. É esta cor que o embed do bot carrega na faixa lateral.", layer: "Núcleo" },
  { name: "Ace Blue Deep", token: "--ace-blue-deep", hex: aceBrandHex.blueDeep, bot: "brand.primaryDeep", use: "Detalhe e contraste sobre o azul.", layer: "Núcleo" },
  { name: "Ace Blue Light", token: "--ace-blue-light", hex: aceBrandHex.blueLight, bot: "brand.primaryLight", use: "Apoio e detalhes claros.", layer: "Núcleo" },
  { name: "Ink", token: "--ace-ink", hex: aceBrandHex.ink, bot: "brand.background", use: "Fundo escuro e texto. No bot, o fundo dos embeds.", layer: "Núcleo" },
  { name: "Eye White", token: "--ace-eye", hex: aceBrandHex.eye, bot: "brand.eyes", use: "Olhos do Ace, sempre. Sobre qualquer cor de esfera.", layer: "Núcleo" },
  { name: "White", token: "--ace-white", hex: aceBrandHex.white, bot: "—", use: "Fundo claro. Só no site; o bot não pinta fundo.", layer: "Núcleo" },
  { name: "Online", token: "--ace-online", hex: aceBrandHex.online, bot: "brand.online", use: "Esfera em estado online.", layer: "Núcleo" },
  { name: "Online Text", token: "--ace-online-text", hex: aceBrandHex.onlineText, bot: "brand.onlineText", use: "Texto “online” legível sobre claro.", layer: "Núcleo" },
  { name: "Error", token: "--ace-error", hex: aceBrandHex.error, bot: "brand.error", use: "Esfera em erro; olhos em X.", layer: "Núcleo" },
  { name: "Unstable", token: "--ace-unstable", hex: aceBrandHex.unstable, bot: "brand.unstable", use: "Esfera instável; olhos em traço.", layer: "Núcleo" },
  { name: "Canary", token: "--ace-canary", hex: aceBrandHex.canary, bot: "brand.canary", use: "Cor do canal canary. Nunca é o padrão — só entra por [data-hue=\"canary\"].", layer: "Canal" },
  { name: "Canary Deep", token: "--ace-canary-deep", hex: aceBrandHex.canaryDeep, bot: "—", use: "Detalhe canary.", layer: "Canal" },
  { name: "Canary Light", token: "--ace-canary-light", hex: aceBrandHex.canaryLight, bot: "—", use: "Apoio canary; texto de aviso no escuro.", layer: "Canal" },
  { name: "Electric", token: "--ace-electric", hex: aceBrandHex.electric, bot: "— (não existe no bot)", use: "O azul do hero, agora em toda a UI: é o --ace-accent (botões, foco, ação). A esfera do Ace continua Ace Blue.", layer: "Núcleo" },
];

type Role = {
  readonly role: string;
  readonly light: string;
  readonly dark: string;
  readonly use: string;
};

const ROLES: readonly Role[] = [
  { role: "--ace-accent", light: "Electric", dark: "#2b78ff", use: "Ação primária da marca (o que o botão e o embed chamam de “a cor”)." },
  { role: "--ace-accent-hover", light: "#0e4cd8", dark: "#4a8dff", use: "Degrau de hover do acento." },
  { role: "--ace-accent-active", light: "#0c41b8", dark: "Electric", use: "Degrau de pressed." },
  { role: "--ace-accent-wash", light: "#e3edff", dark: "#0c1e42", use: "Seleção, chip suave, fundo de badge em destaque." },
  { role: "--ace-accent-line", light: "#134dd1", dark: "#2b78ff", use: "Foco, contorno, ícone sobre branco. No escuro, a linha é a própria marca." },
  { role: "--ace-on-accent", light: "#0f0f0d", dark: "#0f0f0d", use: "Texto sobre o acento — tinta, claro e escuro." },
];

type BotState = {
  readonly id: string;
  readonly label: string;
  readonly hex: string;
  readonly gloss: string;
};

const BOT_STATES: readonly BotState[] = [
  { id: "primary", label: "Padrão", hex: aceBrandHex.blue, gloss: "brand.primary — a faixa de todo embed comum." },
  { id: "online", label: "Online", hex: aceBrandHex.online, gloss: "brand.online — esfera saudável." },
  { id: "error", label: "Erro", hex: aceBrandHex.error, gloss: "brand.error + expressão “erro” (olhos em X)." },
  { id: "unstable", label: "Instável", hex: aceBrandHex.unstable, gloss: "brand.unstable + expressão “instavel” (olhos em traço)." },
  { id: "canary", label: "Canary", hex: aceBrandHex.canary, gloss: "brand.canary — só no canal canary, nunca como padrão." },
];

function Section({
  index,
  kicker,
  title,
  lede,
  children,
  note,
  id,
}: {
  readonly index?: string;
  readonly kicker: string;
  readonly title: string;
  readonly lede?: string;
  readonly children: React.ReactNode;
  readonly note?: string;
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
      {note && <p className="uit-note">{note}</p>}
    </section>
  );
}

const STUDIO_COLORS: readonly { readonly label: string; readonly hex: string }[] = [
  { label: "Ace Blue", hex: aceBrandHex.blue },
  { label: "Canary", hex: aceBrandHex.canary },
  { label: "Online", hex: aceBrandHex.online },
  { label: "Erro", hex: aceBrandHex.error },
  { label: "Instável", hex: aceBrandHex.unstable },
];

const EXPRESSION_IDS = ACE_EXPRESSION_IDS;
const STUDIO_EXPRESSION_IDS = ACE_EXPRESSION_IDS.filter((id) => id !== "working");

const GAZE_OPTIONS: readonly (readonly [string, AceGazeMode])[] = [
  ["Automático", "auto"],
  ["Mouse", "mouse"],
  ["Manual", "man"],
];

const POSE_OPTIONS: readonly (readonly [string, AcePoseId])[] = [
  ["Assinatura", "ass"],
  ["Frontal", "fro"],
];

type StudioGesture = "none" | "breathe" | "excited" | "sleepy";
const GESTURE_OPTIONS: readonly (readonly [string, StudioGesture])[] = [
  ["Padrão", "none"],
  ["Respirar", "breathe"],
  ["Feliz", "excited"],
  ["Dorminhoco", "sleepy"],
];

const STAGE_BG_OPTIONS: readonly (readonly [string, AceStageBgId])[] = [
  ["Transparente", "transp"],
  ["Escuro", "dark"],
  ["Claro", "light"],
];

function AceStudioSection() {
  // Apêndice interativo: estado isolado — arrastar o olhar não rerenderiza o kit.
  const [expression, setExpression] = useState<AceExpressionId>("normal");
  const [studioState, setStudioState] = useState<AceStudioState>("idle");
  const [gestureMode, setGestureMode] = useState<StudioGesture>("breathe");
  const [studioColor, setStudioColor] = useState<string>(aceBrandHex.blue);
  const [gazeMode, setGazeMode] = useState<AceGazeMode>("auto");
  const [gaze, setGaze] = useState<readonly [number, number]>([0, 0]);
  const [pose, setPose] = useState<AcePoseId>("ass");
  const [stageBg, setStageBg] = useState<AceStageBgId>("transp");
  const [blink, setBlink] = useState(true);
  const [blinkAt, setBlinkAt] = useState(0);
  const [blinkHeld, setBlinkHeld] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const gesture = gestureMode === "excited" ? "excited" : gestureMode === "sleepy" ? "sleepy" : null;
  const breathe = gestureMode === "breathe";

  useEffect(() => () => {
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
  }, []);

  const setStudioGaze = useCallback((next: readonly [number, number]) => {
    setGaze((prev) => (prev[0] === next[0] && prev[1] === next[1] ? prev : next));
  }, []);

  const copyColor = useCallback(async () => {
    try { await navigator.clipboard.writeText(studioColor); } catch { /* sem permissão: o toast avisa */ }
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1400);
  }, [studioColor]);

  return (
    <Section
      index="A"
      kicker="Apêndice · Estúdio interativo"
      title="Mexa no Ace"
      lede="Ferramenta, não abertura: expressão, cor de estado e olhar ao vivo. A spec fica na seção 02 — aqui é só para testar."
      note="Arrastar no palco ou usar as setas move o olhar no modo manual; 0 centra."
    >
      <div className="uit-studio">
        <div className="uit-stage-col">
          <div className="uit-stage" data-bg={stageBg}>
            <AceStudioSvg
              expression={expression}
              color={studioColor}
              gazeMode={gazeMode}
              gaze={gaze}
              blinkAt={blinkAt}
              blinkHeld={blinkHeld}
              pose={pose}
              blink={blink}
              breathe={breathe}
              gesture={gesture}
              state={studioState}
              size={450}
              onGazeChange={setStudioGaze}
            />
          </div>
          <div className="uit-studio-info">
            <b>{studioState === "idle" ? ACE_EXPRESSION_LABEL[expression] : ACE_STUDIO_STATE_LABEL[studioState]}</b>
            <span>{studioState === "idle" ? ACE_EXPRESSION_USAGE[expression] : ACE_STUDIO_STATE_USAGE[studioState]}</span>
            <span className="uit-studio-info-hex">{studioColor}</span>
          </div>
        </div>

        <div className="uit-panel">
          <fieldset className="uit-group">
            <legend>Estados</legend>
            <div className="uit-studio-chips" role="group" aria-label="Estado do Ace">
              {ACE_STUDIO_STATES.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={studioState === id}
                  onClick={() => setStudioState(id)}
                >
                  {ACE_STUDIO_STATE_LABEL[id]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Aparência</legend>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-expression-label">Expressão</span>
              <div className="uit-studio-chips" role="group" aria-labelledby="uit-studio-expression-label">
                {STUDIO_EXPRESSION_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={expression === id}
                    onClick={() => setExpression(id)}
                  >
                    {ACE_EXPRESSION_LABEL[id]}
                  </button>
                ))}
              </div>
            </div>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-color-label">Cor da esfera</span>
              <div className="uit-color-row">
                <div className="uit-studio-cols" role="group" aria-labelledby="uit-studio-color-label">
                  {STUDIO_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      className="uit-studio-col"
                      title={`${c.label} ${c.hex}`}
                      aria-label={`${c.label} ${c.hex}`}
                      aria-pressed={studioColor === c.hex}
                      style={{ background: c.hex }}
                      onClick={() => setStudioColor(c.hex)}
                    />
                  ))}
                </div>
                <span className="uit-studio-hex">{studioColor}</span>
                <AceButton variant="outline" size="sm" onClick={() => void copyColor()}>
                  Copiar cor
                </AceButton>
              </div>
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Gesto e olhar</legend>
            <div className="uit-studio-chips" role="group" aria-label="Gesto do Ace">
              {GESTURE_OPTIONS.map(([label, id]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={gestureMode === id}
                  onClick={() => setGestureMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Olhar</legend>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-gaze-label">Modo</span>
              <div className="uit-studio-chips" role="group" aria-labelledby="uit-studio-gaze-label">
                {GAZE_OPTIONS.map(([label, id]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={gazeMode === id}
                    onClick={() => setGazeMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="uit-studio-manual">
                <label>
                  Horizontal
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.01}
                    value={gaze[0]}
                    disabled={gazeMode !== "man"}
                    onChange={(e) => setGaze((prev) => [Number(e.target.value), prev[1]])}
                    aria-label="Olhar horizontal"
                  />
                </label>
                <label>
                  Vertical
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.01}
                    value={gaze[1]}
                    disabled={gazeMode !== "man"}
                    onChange={(e) => setGaze((prev) => [prev[0], Number(e.target.value)])}
                    aria-label="Olhar vertical"
                  />
                </label>
              </div>
              {gazeMode === "mouse" && (
                <p className="uit-field-hint">Mova o cursor pela página — o Ace acompanha.</p>
              )}
              {gazeMode === "man" && (
                <p className="uit-field-hint">Arraste no palco ou use as setas do teclado — o olhar segue.</p>
              )}
            </div>

            <div className="uit-studio-toggles">
              <label>
                <input type="checkbox" checked={blink} onChange={(e) => setBlink(e.target.checked)} />
                Piscar automático
              </label>
              <span className="uit-studio-blink-actions">
                <AceButton size="sm" variant="outline" onClick={() => setBlinkAt(performance.now())}>
                  Piscar agora
                </AceButton>
                <AceButton
                  size="sm"
                  variant={blinkHeld ? "solid" : "outline"}
                  onClick={() => setBlinkHeld((v) => !v)}
                  aria-pressed={blinkHeld}
                >
                  {blinkHeld ? "Soltar piscada" : "Segurar piscada"}
                </AceButton>
              </span>
            </div>
          </fieldset>

          <fieldset className="uit-group">
            <legend>Palco</legend>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-pose-label">Pose</span>
              <div className="uit-studio-chips" role="group" aria-labelledby="uit-studio-pose-label">
                {POSE_OPTIONS.map(([label, id]) => (
                  <button key={id} type="button" aria-pressed={pose === id} onClick={() => setPose(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="uit-field">
              <span className="uit-field-label" id="uit-studio-bg-label">Fundo</span>
              <div className="uit-studio-chips" role="group" aria-labelledby="uit-studio-bg-label">
                {STAGE_BG_OPTIONS.map(([label, id]) => (
                  <button key={id} type="button" aria-pressed={stageBg === id} onClick={() => setStageBg(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>
        </div>
      </div>
      <div className={`uit-toast${copied ? " on" : ""}`} role="status" aria-live="polite">
        {copied ? `Cor ${studioColor} copiada` : ""}
      </div>
    </Section>
  );
}

function ExpressionGallery() {
  // Spec não-interativa do personagem: cada expressão com o seu uso oficial.
  const [active, setActive] = useState<AceExpressionId>("feliz");
  return (
    <div className="uit-spec-expressoes">
      <div className="uit-spec-stage">
        <AceStudioSvg
          expression={active}
          color={aceBrandHex.blue}
          gazeMode="auto"
          gaze={[0, 0]}
          pose="ass"
          blink
          breathe
          size={240}
        />
        <p className="uit-spec-stage-cap">
          <b>{ACE_EXPRESSION_LABEL[active]}</b>
          <span>{ACE_EXPRESSION_USAGE[active]}</span>
        </p>
      </div>
      <ul className="uit-spec-list">
        {EXPRESSION_IDS.map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={active === id}
              onClick={() => setActive(id)}
            >
              <span>{ACE_EXPRESSION_LABEL[id]}</span>
              <small>{ACE_EXPRESSION_USAGE[id]}</small>
            </button>
          </li>
        ))}
      </ul>
      <p className="uit-note">
        Esfera na cor do estado; olhos sempre Eye White (<code>--ace-eye</code>). Pose “assinatura” (ass) é a
        canônica; “frontal” (fro) só para avatar/sistema.
      </p>
    </div>
  );
}

function OpenAceStudio() {
  // Bot no molde open-bot-avatar: definição = path + olhos; estado/mood são pose.
  const [state, setState] = useState<AceOpenState>("working");
  const [mood, setMood] = useState<AceOpenMood>("neutral");
  const [follow, setFollow] = useState(true);

  return (
    <div className="uit-round">
      <div className="uit-round-stage">
        <AceOpenSvg
          definition={ACE_OPEN_DEFINITION}
          state={state}
          mood={mood}
          color={aceBrandHex.blue}
          eyeColor={aceBrandHex.eye}
          size={320}
          followPointer={follow}
        />
        <p className="uit-spec-stage-cap">
          <b>{ACE_OPEN_STATE_LABEL[state]}</b>
          <span>{ACE_OPEN_STATE_USAGE[state]}{mood === "happy" ? " · mood happy" : ""}</span>
        </p>
      </div>

      <div className="uit-panel">
        <fieldset className="uit-group">
          <legend>Estado — o que o bot está fazendo</legend>
          <div className="uit-studio-chips" role="group" aria-label="Estado do bot open">
            {ACE_OPEN_STATES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={state === id}
                onClick={() => setState(id)}
              >
                {ACE_OPEN_STATE_LABEL[id]}
              </button>
            ))}
          </div>
          <p className="uit-field-hint">
            <code>working</code> balança trabalhando com o olhar dartindo e, a cada ~7,5s, fitas varrem ao redor do
            corpo; <code>done</code> celebra em voltas; <code>thinking</code> e <code>blocked</code> trocam o corpo
            pela marca.
          </p>
        </fieldset>

        <fieldset className="uit-group">
          <legend>Mood — como ele se sente</legend>
          <div className="uit-studio-chips" role="group" aria-label="Mood do bot open">
            {(["neutral", "happy"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={mood === id}
                onClick={() => setMood(id)}
              >
                {id === "happy" ? "Happy" : "Neutral"}
              </button>
            ))}
          </div>
          <p className="uit-field-hint">
            Mood veste os olhos por cima de qualquer estado — menos quando a marca substitui o corpo.
          </p>
        </fieldset>

        <fieldset className="uit-group">
          <legend>Olhar</legend>
          <div className="uit-studio-toggles">
            <label>
              <input
                type="checkbox"
                checked={follow}
                onChange={(e) => setFollow(e.target.checked)}
              />
              Seguir o cursor
            </label>
          </div>
          <p className="uit-field-hint">
            Definição: <code>ace-open-studio.tsx</code> — ovo redondo em 100×100, olhos em (50, 50), espaçamento
            16, escala 1.15, validada pelo <code>validateAvatar</code>. O leve ovo (em vez de círculo perfeito) é
            o que dá volume ao girar; trocar o path troca o bot, o renderer oficial não muda.
          </p>
        </fieldset>
      </div>
    </div>
  );
}

function BotSurfaceDemo() {
  const [stateId, setStateId] = useState("primary");
  const current = BOT_STATES.find((s) => s.id === stateId) ?? BOT_STATES[0]!;
  return (
    <div className="uit-bot-demo">
      <div className="uit-embed" style={{ "--embed-accent": current.hex } as CSSProperties}>
        <span className="uit-embed-author">
          <img src="./assets/ace.svg" alt="" width={20} height={20} />
          Ace <span className="uit-note" style={{ margin: 0 }}>· agora</span>
        </span>
        <strong>Comando executado</strong>
        <span style={{ color: "var(--ink-2)", fontSize: 14 }}>
          {ACE_META.defaultPrefix}kick @usuario — a faixa lateral é <code>brand.primary</code>, a primitiva do
          núcleo; estado e expressão seguem a esfera.
        </span>
        <span className="uit-embed-meta">
          embed.color = <code>{current.hex}</code> · {current.gloss}
        </span>
      </div>
      <div className="uit-bot-states" role="group" aria-label="Estado da esfera no bot">
        {BOT_STATES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={stateId === s.id}
            onClick={() => setStateId(s.id)}
          >
            <span className="uit-bot-dot" style={{ background: s.hex }} aria-hidden="true" />
            {s.label}
          </button>
        ))}
      </div>
      <p className="uit-note">
        No bot não há gradiente, dither nem Electric: a marca é cor plana na faixa, autor com avatar e a imagem do
        recurso. <code>src/embed.ts</code> monta isso com <code>brand.primary</code>.
      </p>
    </div>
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
      <div className="uit-trilho uit-trilho-editorial">
        <p className="uit-pane-label">Trilho editorial — Ace Blue puro</p>
        <p className="uit-note" style={{ marginTop: 0 }}>
          Corpo do site, comandos e dashboard: o acento é o núcleo (<code>--ace-accent</code>), sem Electric.
        </p>
        <div className="uit-row">
          <AceButton variant="primary">Salvar alterações</AceButton>
          <AceButton variant="solid">Entrar com Fluxer</AceButton>
          <AceButton variant="outline">Atualizar</AceButton>
          <AceButton variant="ghost">Voltar</AceButton>
          <AceButton variant="danger" size="sm">Banir</AceButton>
        </div>
        <div className="uit-row">
          <AceBadge variant="accent">Novo</AceBadge>
          <AceBadge variant="success">Online</AceBadge>
          <AceBadge variant="warn">Instável</AceBadge>
          <AceBadge variant="danger">Erro</AceBadge>
          <AceBadge variant="neutral">Neutro</AceBadge>
          <AceBadge variant="outline">Outline</AceBadge>
        </div>
        <div className="uit-row">
          <AceChip pressed={chips.mod} onPressedChange={(v) => setChips((c) => ({ ...c, mod: v }))}>
            Moderação
          </AceChip>
          <AceChip pressed={chips.ia} onPressedChange={(v) => setChips((c) => ({ ...c, ia: v }))}>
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
          <input type="search" placeholder="Buscar comando, argumento ou permissão..." aria-label="Buscar comando (placeholder)" />
        </label>
      </div>

      <div className="uit-trilho uit-trilho-hero">
        <p className="uit-pane-label">Trilho hero — camada expressiva</p>
        <p className="uit-note" style={{ marginTop: 0 }}>
          Céu halftone/dither, gradiente de CTA e Electric como acento: só a abertura da home. Sair do hero é sair
          da camada.
        </p>
        <div className="uit-row uit-dark-stage">
          <a className="pill pill-primary" href={ACE_META.inviteUrl} target="_blank" rel="noopener noreferrer">
            Adicionar ao Fluxer
          </a>
          <a className="pill pill-light" href="#/comandos">
            Explorar comandos
          </a>
          <a className="text-link" href="#/comandos" style={{ color: "#ffffff", borderBottomColor: "rgba(255,255,255,0.4)" }}>
            Ver comandos <ArrowUpRightIcon />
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
        <p className="uit-note">
          O pill do hero usa hex chapado no <code>home.css</code>; aqui em cima ele segue <code>--ace-accent</code>{" "}
          só dentro desta página, para o hue valer como spec.
        </p>
      </div>
    </div>
  );
}

export function UiTestsPage() {
  const [hue, setHue] = useState<Hue>("ace");
  const [events, setEvents] = useState(true);
  const [chips, setChips] = useState<Record<string, boolean>>({ mod: true, ia: false });

  return (
    <main id="conteudo" className="uitests ace-ui" data-hue={hue} tabIndex={-1}>
      <div className="uit-wrap">
        {/* 00 — Tese */}
        <header className="uit-hero">
          <p className="uit-kicker">
            <span className="uit-kicker-index">00</span> Brandkit do Ace
          </p>
          <h1 className="uit-hero-title">Uma marca, duas superfícies.</h1>
          <p className="uit-hero-lede">
            O núcleo é um só — primitivas, papéis semânticos e o personagem. A esfera do Ace é Ace Blue, sempre; o
            Electric, azul do hero, assumiu a camada de UI (botões, foco, ação) do site inteiro. O bot usa o núcleo
            reduzido, em cor plana. Halftone e dither seguem só na abertura. Esta página é a fonte das duas.
          </p>
          <div className="uit-hero-grid">
            <div className="uit-hero-stage">
              <AceStudioSvg
                expression="feliz"
                color={aceBrandHex.blue}
                gazeMode="auto"
                gaze={[0, 0]}
                pose="ass"
                blink
                breathe
                size={260}
              />
              <p className="uit-note" style={{ marginTop: 10 }}>
                Esfera Ace Blue, olhos Eye White — o personagem não muda; quem muda é a UI em volta.
              </p>
            </div>
            <div className="uit-hero-hues">
              <p className="uit-pane-label">Os três hues (troque para tingir a página)</p>
              <div className="uit-hues" role="group" aria-label="Hue da marca">
                {HUES.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="uit-hue"
                    aria-pressed={hue === h.id}
                    onClick={() => setHue(h.id)}
                  >
                    <span className="uit-dot" style={{ background: h.dot }} aria-hidden="true" />
                    <span className="uit-hue-text">
                      <span>
                        {h.label} <span className="uit-swatch-hex">{h.hex}</span>
                      </span>
                      <small>{h.role}</small>
                    </span>
                  </button>
                ))}
              </div>
              <p className="uit-note">
                O hue aqui é <em>spec</em>, não tema: ele só existe nesta página (<code>.uitests[data-hue]</code>) e
                tinge a UI — nunca a esfera. Em produção: Ace Blue é o personagem; Electric é a ação (botões, foco);
                canary é canal.
              </p>
              <nav className="uit-index" aria-label="Índice do brandkit">
                {([
                  ["uit-nucleo", "01 Núcleo"],
                  ["uit-o-ace", "02 O Ace"],
                  ["uit-open", "Bot (open)"],
                  ["uit-superficie-bot", "03 Bot"],
                  ["uit-superficie-site", "04 Site"],
                  ["uit-sistema", "05 Sistema"],
                  ["uit-apendice", "Apêndice"],
                ] as const).map(([target, label]) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => {
                      // Não usar href="#...": o roteador lê o hash como rota.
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

        {/* 01 — Núcleo */}
        <Section
          id="uit-nucleo"
          index="01"
          kicker="Núcleo"
          title="Primitivas, papéis e o espelho do bot"
          lede="Tudo nasce aqui: primitivas cruas do kit, papéis semânticos por tema e o espelho numérico que o bot consome. Nenhum hex oficial mora fora disto."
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
                      <span className="uit-layer" data-layer={p.layer === "Expressiva" ? "expressiva" : p.layer === "Canal" ? "canal" : "nucleo"}>
                        {p.layer}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="uit-subhead">Papéis semânticos — claro / escuro</h3>
          <p className="uit-note" style={{ marginTop: 0, marginBottom: 12 }}>
            É o papel que o componente consome, nunca a primitiva direto. O tema resolve o degrau: no escuro o acento
            desce um tom para não gritar (<code>ace-brand.css</code>, <code>[data-theme="dark"]</code>).
          </p>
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
          <p className="uit-note">
            Fonte: <code>assets/brand/03-cores/ace-colors.json</code> → <code>ace-brand.css</code> (primitivas{" "}
            <code>--ace-*</code>) → <code>ace-brand.ts</code> / <code>src/brand.ts</code> (espelhos). Mudar a marca é
            mudar lá e aqui.
          </p>
        </Section>

        {/* 02 — O Ace */}
        <Section
          id="uit-o-ace"
          index="02"
          kicker="O Ace"
          title="O personagem é a marca"
          lede="Esfera Ace Blue, cor de estado e olhos Eye White. Cada expressão tem um uso oficial — não é enfeite, é vocabulário."
          note="A esfera base é sempre Ace Blue (brand.primary); online/erro/instável são estados, não o corpo. A expressão segue o evento. Electric nunca entra aqui — é cor de UI."
        >
          <ExpressionGallery />
        </Section>

        {/* Bot (open) — renderer completo no molde deles */}
        <Section
          id="uit-open"
          index="02·"
          kicker="Bot (open)"
          title="Um bot no molde open-bot-avatar"
          lede="O terceiro corpo — o fiel: monta o renderer oficial do open-bot-avatar (volume 3D inferido pela silhueta, olhos que morpham entre pill, arco e fenda, fitas varrendo o corpo no working e celebrando no done) a partir da definição redonda do Ace."
          note="Componente em home/ace-open-studio.tsx sobre o pacote open-bot-avatar (MIT) — sem reimplementação. Trocar de bot é trocar a definição; o motor de pose/olhos/marcas/fitas não muda."
        >
          <OpenAceStudio />
        </Section>

        {/* 03 — Superfície Bot */}
        <Section
          id="uit-superficie-bot"
          index="03"
          kicker="Superfície Bot"
          title="A marca reduzida ao embed"
          lede="No Fluxer, a identidade é: faixa lateral em brand.primary, autor com avatar, a imagem do recurso. Sem gradiente, sem dither, sem Electric — cor plana e estado."
        >
          <BotSurfaceDemo />
        </Section>

        {/* 04 — Superfície Site */}
        <Section
          id="uit-superficie-site"
          index="04"
          kicker="Superfície Site"
          title="A UI no azul do hero; o Ace, intacto"
          lede="Botões, foco, badges e ação falam Electric (--ace-accent) no site inteiro — comandos e dashboard inclusive. A esfera do personagem continua Ace Blue: o hero veste a página, não o Ace. Halftone/dither seguem só na abertura."
        >
          <SiteSurfaceDemo events={events} setEvents={setEvents} chips={chips} setChips={setChips} />
        </Section>

        {/* 05 — Sistema e regras */}
        <Section
          id="uit-sistema"
          index="05"
          kicker="Sistema e regras"
          title="Tipo, componentes e o que nunca fazer"
          lede="Geist é a voz escrita do Ace; os componentes são os papéis acima vestidos. As regras fecham o kit: o que é padrão, o que é camada e o que é proibido."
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
            <div className="uit-type-row">
              <span className="uit-pane-label">Serif — <code>--ace-font-serif</code></span>
              <p className="uit-type-serif">Geist Serif — apoio editorial pontual, quando disponível.</p>
            </div>
          </div>

          <div className="uit-rules">
            <div className="uit-rule" data-kind="nunca">
              <h3>Nunca</h3>
              <ul>
                <li>Canary como padrão — é canal, só via <code>[data-hue="canary"]</code>.</li>
                <li>Halftone/dither e gradiente fora do hero — a expressão mora só na abertura.</li>
                <li>Hex novo fora das primitivas — fase nova pede papel novo, não cor nova.</li>
                <li>Olhos que não sejam Eye White sobre a esfera.</li>
                <li>Electric na esfera — o azul do hero é UI (botão, foco, ação), nunca o corpo do Ace.</li>
              </ul>
            </div>
            <div className="uit-rule" data-kind="sempre">
              <h3>Sempre</h3>
              <ul>
                <li>UI = Electric (<code>--ace-accent</code>), claro ou escuro pelo papel — o azul do hero em botões e afins.</li>
                <li>Personagem = Ace Blue (<code>--ace-blue</code> / <code>brand.primary</code>), sempre.</li>
                <li>Bot consome o espelho (<code>brand.*</code> em <code>src/brand.ts</code>); site consome o token.</li>
                <li>Estado por esfera, expressão por evento — cada um no seu papel.</li>
                <li>Foco visível no anel da marca (<code>--ace-accent-line</code>) em todo interativo.</li>
              </ul>
            </div>
          </div>
        </Section>

        {/* Apêndice */}
        <div id="uit-apendice">
          <AceStudioSection />
        </div>
      </div>
    </main>
  );
}
