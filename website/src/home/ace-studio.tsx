import { useEffect, useId, useRef, useState } from "react";
import { aceBrandHex } from "@/brand/ace-brand";
import { aceRoundDoneRibbon, aceRoundWorkingRibbon, ribbonDash, shadeHex } from "./ace-round-studio";

/* Ace Studio em SVG vetorial: esfera e olhos como paths/polígonos projetados
   em 3D, olhar com spring, piscada e respiração. Nada de canvas rasterizado —
   a borda da esfera é um <circle> e os olhos são <path> suaves em qualquer zoom.
   Geometria herdada do Estúdio original em canvas (mesmos parâmetros).
   Fonte das expressões: assets/brand/04-expressoes/ (arte oficial). */

export type AceExpressionId =
  | "normal" | "feliz" | "sonolento" | "surpreso" | "pontos"
  | "irritado" | "triste" | "empolgado" | "indiferente" | "erro"
  | "instavel" | "working";

export type AceGazeMode = "auto" | "mouse" | "man";
export type AcePoseId = "ass" | "fro";
export type AceStageBgId = "transp" | "dark" | "light";

export type AceStudioState = "idle" | "thinking" | "working" | "waiting" | "blocked" | "done";
export const ACE_STUDIO_STATES: readonly AceStudioState[] = ["idle", "thinking", "working", "waiting", "blocked", "done"];
export const ACE_STUDIO_STATE_LABEL: Record<AceStudioState, string> = {
  idle: "Idle",
  thinking: "Thinking",
  working: "Working",
  waiting: "Waiting",
  blocked: "Blocked",
  done: "Done",
};
export const ACE_STUDIO_STATE_USAGE: Record<AceStudioState, string> = {
  idle: "Corpo em repouso",
  thinking: "Três pontos que saltam em turno",
  working: "Faixa varre ao redor do corpo",
  waiting: "Inclinado, olhos em fendas e suspiro",
  blocked: "O “!” que salta",
  done: "Celebração: fitas em voltas",
};

const TAU = Math.PI * 2;
const U0 = 0.3242;
const RU = 0.1282;
const HH = 0.2781;
const R2 = RU * 0.55;
const HAPPY: readonly (readonly [number, number])[] = [[-0.19, 0.09], [0, -0.12], [0.19, 0.09]];

type Pt = readonly [number, number];
type Poly = readonly Pt[];

const cap = (ru: number, hh: number, phi = 0, dv = 0, n = 12): Poly[] => {
  const rv = Math.min(ru, hh);
  const p: Pt[] = [];
  for (let j = 0; j <= n; j += 1) { const t = (Math.PI * j) / n; p.push([ru * Math.cos(t), -(hh - rv) - rv * Math.sin(t)]); }
  for (let j = 0; j <= n; j += 1) { const t = (Math.PI * j) / n; p.push([-ru * Math.cos(t), (hh - rv) + rv * Math.sin(t)]); }
  const c = Math.cos(phi); const s = Math.sin(phi);
  return [p.map(([u, v]): Pt => [u * c - v * s, dv + u * s + v * c])];
};

const stk = (pts: readonly Pt[], r = R2, n = 12): Poly[] => {
  const o: Poly[] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    for (let j = 0; j <= n; j += 1) {
      const f = j / n;
      const cu = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * f;
      const cv = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * f;
      o.push(Array.from({ length: 10 }, (_, k): Pt => [cu + r * Math.cos((TAU * k) / 10), cv + r * Math.sin((TAU * k) / 10)]));
    }
  }
  return o;
};

export const ACE_EXPRESSION_IDS = [
  "normal", "feliz", "sonolento", "surpreso", "pontos",
  "irritado", "triste", "empolgado", "indiferente", "erro",
  "instavel", "working",
] as const satisfies readonly AceExpressionId[];

export const ACE_EXPRESSIONS: Record<AceExpressionId, (s: number) => Poly[]> = {
  normal: () => cap(RU, HH),
  feliz: () => stk(HAPPY),
  sonolento: () => stk([[-0.18, -0.07], [-0.09, 0.03], [0, 0.065], [0.09, 0.03], [0.18, -0.07]]),
  surpreso: () => cap(RU * 0.8, HH * 1.22),
  pontos: () => cap(RU * 1.05, RU * 1.05),
  irritado: (s) => cap(RU, HH, -0.5 * s),
  triste: (s) => cap(RU, HH, 0.5 * s),
  empolgado: (s) => { const g = -s; return stk([[-0.11 * g, -0.13], [0.11 * g, 0], [-0.11 * g, 0.13]]); },
  indiferente: () => cap(RU, HH * 0.75, Math.PI / 2),
  erro: () => [...stk([[-0.1, -0.1], [0.1, 0.1]]), ...stk([[0.1, -0.1], [-0.1, 0.1]])],
  instavel: (s) => (s < 0 ? stk([[-0.17, -0.02], [0.17, -0.02]], 0.05) : stk([[-0.12, 0.06], [0.12, 0.06]], 0.05)),
  // working mantém os mesmos olhos do normal; a diferença é a faixa ao redor.
  working: () => cap(RU, HH),
};

export const ACE_EXPRESSION_USAGE: Record<AceExpressionId, string> = {
  normal: "",
  feliz: "Comando concluído com sucesso",
  sonolento: "Ociosidade; modo de espera",
  surpreso: "Novo evento",
  pontos: "Carregando; aguardando",
  irritado: "Permissão negada",
  triste: "Falha comum",
  empolgado: "Celebração",
  indiferente: "Sem alteração",
  erro: "Falha crítica",
  instavel: "Serviço degradado",
  working: "Trabalhando; aguardando resposta",
};

/* Rótulos em português do Estúdio. Os ids internos ficam (geometria intacta);
   só o nome exibido muda: irritado → Preocupado, triste → Irritado. */
const EXPRESSION_LABEL_OVERRIDES: Partial<Record<AceExpressionId, string>> = {
  irritado: "Preocupado",
  triste: "Irritado",
  instavel: "Instável",
  working: "Working",
};

export const ACE_EXPRESSION_LABEL: Record<AceExpressionId, string> = Object.fromEntries(
  (Object.keys(ACE_EXPRESSION_USAGE) as AceExpressionId[]).map((id) => [
    id,
    EXPRESSION_LABEL_OVERRIDES[id] ?? id[0]!.toUpperCase() + id.slice(1),
  ]),
) as Record<AceExpressionId, string>;

const POSE: Record<AcePoseId, readonly [number, number, number]> = {
  ass: [0.3794, 0.5258, -0.6234],
  fro: [0.3, 0.24, -0.18],
};

/* ViewBox lógico 0–100: a esfera ocupa R=44 no centro; os olhos são projetados
   da mesma forma 3D do Estúdio original, mas emitidos como <path> vetorial. */
const VB = 100;
const VIEW_PAD = 18;
const CENTER = VB / 2;
const SPHERE_R = 44;

/* Faixa do working (mesma geometria/ritmo do round studio). */
const WORKING_RIBBON_R = 48;
const WORKING_RIBBON_WIDTH = 4.2;
const WORKING_RIBBON_COUNT = 4;
const WORKING_RIBBON_SEED = 1337;

/* Marcas do molde open-bot-avatar: unit = menor lado do corpo, 34..78. */
const MARK_UNIT = Math.min(78, Math.max(34, SPHERE_R * 2));
const f2 = (n: number) => {
  const v = Math.round(n * 100) / 100;
  return (Object.is(v, -0) ? 0 : v).toString();
};
const capsule = (w: number, h: number) => {
  const r = w / 2;
  const y = h / 2 - r;
  return `M${f2(-r)} ${f2(-y)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(r)} ${f2(-y)}L${f2(r)} ${f2(y)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(-r)} ${f2(y)}Z`;
};

/** Volta 360° que começa e termina na pose signature, com respiro nas pontas. */
const spin360 = (age: number, cycle: number): number => {
  const p = (((age % cycle) + cycle) % cycle) / cycle;
  const k = Math.min(1, Math.max(0, (p - 0.12) / 0.76));
  return k * k * (3 - 2 * k) * TAU;
};

const POLY_CACHE = new Map<string, readonly Poly[]>();
function expressionPolys(ex: AceExpressionId, s: number): readonly Poly[] {
  const key = `${ex}:${s}`;
  let cached = POLY_CACHE.get(key);
  if (!cached) {
    cached = ACE_EXPRESSIONS[ex](s);
    POLY_CACHE.set(key, cached);
  }
  return cached;
}

export function aceEyePaths(
  ex: AceExpressionId,
  poseId: AcePoseId,
  g: readonly [number, number],
  q = 1,
  yaw = 0,
): string[] {
  const pose = POSE[poseId];
  const a = pose[0] + yaw + g[0] * 0.45;
  const b = pose[1] - g[1] * 0.4;
  const c = pose[2];
  const ca = Math.cos(a), sa = Math.sin(a);
  const cb = Math.cos(b), sb = Math.sin(b);
  const cc = Math.cos(c), sc = Math.sin(c);
  const paths: string[] = [];
  for (const s of [-1, 1]) {
    for (const poly of expressionPolys(ex, s)) {
      let d = "";
      let n = 0;
      for (const [du, dv] of poly) {
        const u = s * U0 + du;
        const v = dv * q;
        let x = Math.sin(u) * Math.cos(v);
        let y = Math.sin(v);
        let z = Math.cos(u) * Math.cos(v);
        let t = x * cc - y * sc; y = x * sc + y * cc; x = t;
        t = x * ca + z * sa; z = -x * sa + z * ca; x = t;
        t = y * cb - z * sb; z = y * sb + z * cb; y = t;
        if (z < 0.02) continue;
        const px = CENTER + SPHERE_R * x;
        const py = CENTER + SPHERE_R * y;
        d += n === 0 ? `M${px.toFixed(2)} ${py.toFixed(2)}` : `L${px.toFixed(2)} ${py.toFixed(2)}`;
        n += 1;
      }
      if (n > 2) paths.push(`${d}Z`);
    }
  }
  return paths;
}


type AceFrame = {
  readonly g: readonly [number, number];
  readonly k: number;
  readonly sc: number;
  readonly t: number;
  readonly exprAge: number;
  readonly gestureAge: number;
  readonly ribbonWeight: number;
  readonly ribbonSweep: number;
  readonly swell: number;
  readonly still: boolean;
};

type AceDot = { readonly cx: number; readonly cy: number; readonly r: number };
type AceBang = { readonly barW: number; readonly barH: number; readonly dotR: number; readonly barY: number; readonly dotY: number; readonly turnDeg: number };

type AceGeometry = {
  readonly bodyVisible: boolean;
  readonly bodyTransform: string;
  readonly sphereR: number;
  readonly paths: readonly string[];
  readonly thinking: boolean;
  readonly blocked: boolean;
  readonly dots: readonly AceDot[];
  readonly bang: AceBang | null;
  readonly showRibbon: boolean;
  readonly ribbonScale: string;
  readonly sweepDeg: number;
  readonly ribbonWeight: number;
};

function computeAceGeometry(
  frame: AceFrame,
  expression: AceExpressionId,
  pose: AcePoseId,
  state: AceStudioState,
  gesture: "excited" | "sleepy" | null,
): AceGeometry {
  const thinking = state === "thinking";
  const blocked = state === "blocked";
  const bodyVisible = !thinking && !blocked;
  const t = frame.t;
  let roll = 0;
  let lift = 0;
  let sx = 1;
  let sy = 1;
  let eyeNarrow = 1;
  let donePulse = 1;
  let yaw = 0;
  let eyeGaze: readonly [number, number] = frame.g;
  if (bodyVisible && !frame.still) {
    if (state === "done") {
      roll = 1.6 * Math.sin((TAU * t) / 6.6 + 2);
      lift = -0.45 * (1 - Math.cos((TAU * t) / 4.25));
      const breath = Math.sin((TAU * t) / 4.25 - Math.PI / 2);
      sx = 1 - 0.008 * breath;
      sy = 1 + 0.012 * breath;
      lift -= 2.2 * frame.swell;
      sy += 0.04 * frame.swell;
      donePulse = 1 + 0.012 * Math.sin(TAU * t * 0.9);
      if (frame.ribbonWeight > 0.01) {
        yaw = frame.ribbonSweep / 3;
        eyeGaze = [0, 0];
      }
    } else if (state === "waiting") {
      const p = (((t % 6.5) + 6.5) % 6.5) / 6.5;
      const sigh = Math.sin(TAU * Math.min(1, Math.max(0, p / 0.33)));
      roll = 7 + 1.2 * Math.sin((TAU * t) / 6.4 + 2);
      lift = -0.3 * (1 - Math.cos((TAU * t) / 6.5));
      sy = 1 + 0.025 * sigh;
      sx = 1 - 0.012 * sigh;
      eyeNarrow = 0.47;
      eyeGaze = [
        Math.max(-1, Math.min(1, frame.g[0] + 0.5 + 0.15 * Math.sin((TAU * t) / 8.2))),
        Math.max(-1, Math.min(1, frame.g[1] + 0.1)),
      ];
    } else if (gesture === "excited") {
      const period = 0.92;
      const gAge = frame.gestureAge;
      const p = (((gAge % period) + period) % period) / period;
      const air = 4 * p * (1 - p);
      const land = Math.min(1, Math.max(0, 1 - Math.min(p, 1 - p) / 0.12));
      lift = -3.2 * air;
      sy = 1 - 0.09 * land + 0.03 * air;
      sx = 1 + 0.07 * land - 0.015 * air;
      roll = 4.5 * Math.sin((TAU * gAge) / (period * 2));
      yaw = spin360(gAge, period);
      eyeGaze = [0, 0];
    } else if (gesture === "sleepy") {
      roll = 6 + 1.4 * Math.sin((TAU * t) / 6);
      lift = -0.2 * (1 - Math.cos((TAU * t) / 5));
      eyeNarrow = 0.45;
    } else if (state === "idle") {
      const restBreath = Math.sin((TAU * t) / 3.4 - Math.PI / 2);
      roll = 1.6 * Math.sin((TAU * t) / 5.3 + 2);
      lift = -0.45 * (1 - Math.cos((TAU * t) / 3.4));
      sx = 1 - 0.008 * restBreath;
      sy = 1 + 0.012 * restBreath;
    }
  }
  const paths = aceEyePaths(expression, pose, eyeGaze, (1 - 0.93 * frame.k) * eyeNarrow, yaw);
  const radiusScale = state === "done" ? frame.sc * donePulse : frame.sc;
  const sphereR = SPHERE_R * radiusScale;
  const showRibbon = (state === "working" || state === "done") && frame.ribbonWeight > 0.01;
  const bodyTransform = `translate(${CENTER} ${CENTER + lift}) rotate(${roll} ${CENTER} ${CENTER}) scale(${sx} ${sy}) translate(${-CENTER} ${-CENTER})`;

  const dots: AceDot[] = thinking
    ? [0, 1, 2].map((i) => {
        const r = 0.1 * MARK_UNIT;
        const step = 0.31 * MARK_UNIT;
        const p = frame.still ? 0 : (((frame.t - i * 0.17) % 1.25) + 1.25) % 1.25 / 1.25;
        const hop = p < 0.4 ? Math.sin(Math.PI * (p / 0.4)) : 0;
        return {
          cx: CENTER + (i - 1) * step,
          cy: CENTER - 0.16 * MARK_UNIT * hop,
          r: r * (1 + 0.12 * hop),
        };
      })
    : [];

  let bang: AceBang | null = null;
  if (blocked) {
    const barW = 0.21 * MARK_UNIT;
    const barH = 0.5 * MARK_UNIT;
    const dotR = 0.115 * MARK_UNIT;
    const gap = 0.1 * MARK_UNIT;
    const total = barH + gap + 2 * dotR;
    const p = frame.still ? 1 : (((frame.t % 2.6) + 2.6) % 2.6) / 2.6;
    const alarm = p < 0.3 ? p / 0.3 : 1;
    const jump = frame.still ? 0 : Math.sin(Math.PI * alarm);
    const turn = frame.still ? 0 : 0.2 * Math.sin(TAU * 3 * alarm) * (1 - alarm);
    const lift = -0.09 * MARK_UNIT * jump;
    bang = {
      barW,
      barH,
      dotR,
      barY: CENTER - total / 2 + barH / 2 + lift,
      dotY: CENTER + total / 2 - dotR + lift * 0.45,
      turnDeg: (turn * 180) / Math.PI,
    };
  }

  const ribbonScale = `translate(${CENTER} ${CENTER}) scale(${radiusScale}) translate(${-CENTER} ${-CENTER})`;
  const sweepDeg = (frame.ribbonSweep * 180) / Math.PI;

  return {
    bodyVisible,
    bodyTransform,
    sphereR,
    paths,
    thinking,
    blocked,
    dots,
    bang,
    showRibbon,
    ribbonScale,
    sweepDeg,
    ribbonWeight: frame.ribbonWeight,
  };
}

export type AceStudioProps = {
  readonly expression: AceExpressionId;
  readonly color: string;
  readonly gazeMode: AceGazeMode;
  readonly gaze: readonly [number, number];
  /** Pisca uma vez quando o valor muda (timestamp); 0 = sem piscada forçada. */
  readonly blinkAt?: number;
  /** Segura os olhos fechados enquanto true (sobrepõe a piscada automática). */
  readonly blinkHeld?: boolean;
  readonly pose: AcePoseId;
  readonly blink: boolean;
  readonly breathe: boolean;
  /** Gesto do corpo: "excited" salta; "sleepy" inclina e estreita os olhos. */
  readonly gesture?: "excited" | "sleepy" | null;
  /** Velocidade do olhar: normal ou fast (2× mais rápido). */
  readonly lookSpeed?: "normal" | "fast";
  /** Estado do bot: thinking/blocked cedem o corpo à marca; working/done vestem fitas. */
  readonly state?: AceStudioState;
  /** Corpo parado: sem olhar automático, balanço ou respiração; pisca só se blink/blinkAt pedir. */
  readonly still?: boolean;
  /** Margem do viewBox em unidades (padrão do estúdio; 0 para ícones/avatares). */
  readonly pad?: number;
  /** Imagem decorativa (sem role/aria-label, aria-hidden). */
  readonly decorative?: boolean;
  readonly size?: number;
  readonly className?: string;
  /** Arrastar no palco move o olhar (só no modo manual). */
  readonly onGazeChange?: (gaze: readonly [number, number]) => void;
};

/** Ace vivo em SVG: spring de olhar, piscada a cada 3–6s, respiração sutil. */
export function AceStudioSvg({
  expression,
  color,
  gazeMode,
  gaze,
  blinkAt = 0,
  blinkHeld = false,
  pose,
  blink,
  breathe,
  gesture = null,
  lookSpeed = "normal",
  state = "idle",
  still = false,
  pad = VIEW_PAD,
  decorative = false,
  size = 340,
  className,
  onGazeChange,
}: AceStudioProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const reactId = useId();
  const clipUid = reactId.replace(/[^a-zA-Z0-9_-]/g, "");
  const stateRef = useRef({
    tgt: [0, 0] as [number, number],
    g: [0, 0] as [number, number],
    v: [0, 0] as [number, number],
    nb: 2,
    bt: -9,
    last: 0,
    lastState: null as AceStudioState | null,
    stateBorn: 0,
    lastExpression: null as AceExpressionId | null,
    expressionBorn: 0,
    lastGesture: undefined as "excited" | "sleepy" | null | undefined,
    gestureBorn: 0,
  });
  const gazeRef = useRef(gaze);
  const modeRef = useRef(gazeMode);
  const propsRef = useRef({ expression, color, pose, blink, breathe, blinkAt, blinkHeld, gesture, lookSpeed, state, still });
  const gazeChangeRef = useRef(onGazeChange);
  gazeRef.current = gaze;
  modeRef.current = gazeMode;
  gazeChangeRef.current = onGazeChange;
  propsRef.current = { expression, color, pose, blink, breathe, blinkAt, blinkHeld, gesture, lookSpeed, state, still };

  const frameRef = useRef<AceFrame>({
    g: [0, 0],
    k: 0,
    sc: 1,
    t: 0,
    exprAge: 0,
    gestureAge: 0,
    ribbonWeight: 0,
    ribbonSweep: 0,
    swell: 0,
    still: false,
  });
  const [, setRenderTick] = useState(0);
  const bodyRef = useRef<SVGGElement | null>(null);
  const sphereRef = useRef<SVGCircleElement | null>(null);
  const pathRefs = useRef<Array<SVGPathElement | null>>([]);
  const renderedPathCount = useRef(0);
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = motionQuery.matches;
    const st = stateRef.current;
    let rafId = 0;
    let alive = true;
    let visible = true;

    const stop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (modeRef.current !== "mouse" || !visible) return;
      const rect = svg.getBoundingClientRect();
      const x = (e.clientX - (rect.left + rect.width / 2)) / (window.innerWidth / 2);
      const y = (e.clientY - (rect.top + rect.height / 2)) / (window.innerHeight / 2);
      st.tgt = [Math.max(-1, Math.min(1, x * 1.6)), Math.max(-1, Math.min(1, y * 1.6))];
    };
    window.addEventListener("pointermove", onPointerMove);

    // Arrastar no palco (modo manual): o olhar segue o dedo/cursor, com spring.
    let dragging = false;
    let dragId: number | null = null;
    const dragGaze = (e: PointerEvent) => {
      const rect = svg.getBoundingClientRect();
      const gx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const gy = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const next: readonly [number, number] = [
        Math.max(-1, Math.min(1, gx)),
        Math.max(-1, Math.min(1, gy)),
      ];
      const cur = gazeRef.current;
      if (cur[0] !== next[0] || cur[1] !== next[1]) gazeChangeRef.current?.(next);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (modeRef.current !== "man") return;
      dragging = true;
      dragId = e.pointerId;
      try { svg.setPointerCapture(e.pointerId); } catch { /* captura indisponível: move com o dedo mesmo */ }
      dragGaze(e);
    };
    const onDragMove = (e: PointerEvent) => { if (dragging && e.pointerId === dragId) dragGaze(e); };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== dragId) return;
      dragging = false;
      dragId = null;
      try { svg.releasePointerCapture(e.pointerId); } catch { /* já liberado */ }
    };
    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("pointermove", onDragMove);
    svg.addEventListener("pointerup", onPointerUp);
    svg.addEventListener("pointercancel", onPointerUp);

    const applyFast = (fv: AceFrame) => {
      const p = propsRef.current;
      const geo = computeAceGeometry(fv, p.expression, p.pose, p.state, p.gesture);
      if (geo.paths.length !== renderedPathCount.current) {
        setRenderTick((n) => n + 1);
        return;
      }
      const body = bodyRef.current;
      if (body) {
        const next = geo.bodyTransform;
        if (body.getAttribute("transform") !== next) body.setAttribute("transform", next);
      }
      const sphere = sphereRef.current;
      if (sphere) {
        const next = String(geo.sphereR);
        if (sphere.getAttribute("r") !== next) sphere.setAttribute("r", next);
      }
      for (let i = 0; i < geo.paths.length; i += 1) {
        const el = pathRefs.current[i];
        if (el) {
          const next = geo.paths[i]!;
          if (el.getAttribute("d") !== next) el.setAttribute("d", next);
        }
      }
    };

    const tick = (ms: number) => {
      rafId = 0;
      if (!alive) return;
      const t = ms / 1000;
      const dt = Math.min(0.05, st.last === 0 ? 0.016 : t - st.last);
      st.last = t;
      const g = gazeRef.current;
      const p = propsRef.current;
      const speed = p.lookSpeed;
      const rate = speed === "normal" ? 1 : 2;
      if (modeRef.current === "auto") {
        // Olhar visível: vai até 0.85 pra direita, meia volta pra esquerda (-0.425)
        // e um pouco mais de amplitude pra cima/baixo (±0.5).
        const ta = t * rate;
        st.tgt = [0.2125 + 0.6375 * Math.sin(ta * 1.2), Math.sin(ta * 0.86) * 0.5];
      } else if (modeRef.current === "man") st.tgt = [g[0], g[1]];
      const kSpring = speed === "fast" ? 70 * 2 * 2 : 70;
      const cSpring = speed === "fast" ? 13 * 2 : 13;
      for (let i = 0; i < 2; i += 1) {
        st.v[i]! += (kSpring * (st.tgt[i]! - st.g[i]!) - cSpring * st.v[i]!) * dt;
        st.g[i]! += st.v[i]! * dt;
      }
      if (t > st.nb) { st.bt = t; st.nb = t + 3 + Math.random() * 3; }
      // Piscada: automática (3–6s), forçada (blinkAt novo) ou segurada (blinkHeld).
      const forced = p.blinkAt > 0 ? Math.max(0, 1 - (performance.now() - p.blinkAt) / 220) : 0;
      const stillNow = reduce || p.still;
      const auto = !reduce && p.blink && t - st.bt < 0.2 ? 0.5 - 0.5 * Math.cos((TAU * (t - st.bt)) / 0.2) : 0;
      const k = p.blinkHeld ? 1 : Math.max(forced, auto);
      const sc = p.breathe && !stillNow ? 1 + 0.014 * Math.sin(t * 1.6) : 1;
      if (st.lastState !== p.state) { st.lastState = p.state; st.stateBorn = t; }
      if (st.lastExpression !== p.expression) { st.lastExpression = p.expression; st.expressionBorn = t; }
      if (st.lastGesture !== p.gesture) { st.lastGesture = p.gesture; st.gestureBorn = t; }
      const age = t - st.stateBorn;
      const workingRibbon = p.state === "working" && !reduce ? aceRoundWorkingRibbon(WORKING_RIBBON_SEED, age) : null;
      const doneRibbon = p.state === "done" && !reduce ? aceRoundDoneRibbon(WORKING_RIBBON_SEED, age) : null;
      const ribbon = workingRibbon ?? doneRibbon;
      const fv: AceFrame = {
        g: stillNow ? [0, 0] : [st.g[0]!, st.g[1]!],
        k,
        sc,
        t,
        exprAge: t - st.expressionBorn,
        gestureAge: t - st.gestureBorn,
        ribbonWeight: ribbon?.weight ?? 0,
        ribbonSweep: ribbon?.sweep ?? 0,
        swell: doneRibbon?.swell ?? 0,
        still: stillNow,
      };
      frameRef.current = fv;
      if (visible) {
        if (p.state === "idle" && p.gesture === null) {
          applyFast(fv);
        } else {
          setRenderTick((n) => n + 1);
        }
      }
      if ((reduce || (p.still && !p.blink)) && !p.blinkHeld && forced === 0) return;
      if (!visible || document.hidden) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const start = () => {
      if (!alive || rafId !== 0 || !visible || document.hidden) return;
      rafId = window.requestAnimationFrame(tick);
    };
    wakeRef.current = start;

    // Pausa quando o palco sai da tela (economiza bateria/CPU em páginas longas).
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) start(); else stop();
      },
      { threshold: 0.05 },
    );
    intersectionObserver.observe(svg);

    const handleVisibility = () => {
      if (document.hidden) stop(); else start();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    const handleReduce = (event: MediaQueryListEvent) => {
      reduce = event.matches;
      if (reduce) {
        frameRef.current = { ...frameRef.current, g: [0, 0], k: 0, sc: 1, ribbonWeight: 0, ribbonSweep: 0, swell: 0, still: true };
        setRenderTick((n) => n + 1);
        stop();
      } else {
        start();
      }
    };
    motionQuery.addEventListener("change", handleReduce);

    start();

    return () => {
      alive = false;
      stop();
      wakeRef.current = () => {};
      window.removeEventListener("pointermove", onPointerMove);
      svg.removeEventListener("pointerdown", onPointerDown);
      svg.removeEventListener("pointermove", onDragMove);
      svg.removeEventListener("pointerup", onPointerUp);
      svg.removeEventListener("pointercancel", onPointerUp);
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleReduce);
    };
  }, []);

  useEffect(() => {
    wakeRef.current();
  }, [blinkAt, blinkHeld, state, gesture, expression, pose, gazeMode, gaze, blink, breathe, lookSpeed, still]);

  // Teclado no palco (modo manual): setas movem o olhar em passos de 0.1.
  const onKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (gazeMode !== "man" || !onGazeChange) return;
    const step = e.shiftKey ? 0.25 : 0.1;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    let next: readonly [number, number] | null = null;
    if (e.key === "ArrowLeft") next = [clamp(gaze[0] - step), gaze[1]];
    else if (e.key === "ArrowRight") next = [clamp(gaze[0] + step), gaze[1]];
    else if (e.key === "ArrowUp") next = [gaze[0], clamp(gaze[1] - step)];
    else if (e.key === "ArrowDown") next = [gaze[0], clamp(gaze[1] + step)];
    else if (e.key === "0") next = [0, 0];
    if (next) { e.preventDefault(); onGazeChange(next); }
  };

  const frame = frameRef.current;
  const geo = computeAceGeometry(frame, expression, pose, state, gesture);
  renderedPathCount.current = geo.paths.length;
  const {
    bodyVisible,
    bodyTransform,
    sphereR,
    paths,
    thinking,
    blocked,
    dots: dotsMark,
    bang: bangMark,
    showRibbon,
    ribbonScale,
    sweepDeg,
    ribbonWeight,
  } = geo;
  const ribbonRings =
    state === "done"
      ? [-32, 0, 32].map((tilt, idx) => ({ tilt, count: 3, idx }))
      : [{ tilt: 0, count: WORKING_RIBBON_COUNT, idx: 0 }];
  const renderRibbon = (
    side: "front" | "back",
    ring: { readonly tilt: number; readonly count: number; readonly idx: number },
  ) => (
    <g key={`${side}-${ring.idx}`} clipPath={`url(#${clipUid}-${side})`} opacity={ribbonWeight}>
      <g transform={`rotate(${ring.tilt} ${CENTER} ${CENTER})`}>
        <g transform={`rotate(${sweepDeg} ${CENTER} ${CENTER})`}>
          <circle
            cx={CENTER}
            cy={CENTER}
            r={WORKING_RIBBON_R}
            fill="none"
            stroke={shadeHex(color, side === "front" ? 0.42 + ring.idx * 0.05 : -0.15)}
            strokeWidth={WORKING_RIBBON_WIDTH}
            strokeLinecap="round"
            strokeDasharray={ribbonDash(ring.count)}
            pathLength={100}
            transform={ribbonScale}
          />
        </g>
      </g>
    </g>
  );

  return (
    <svg
      ref={svgRef}
      className={className}
      viewBox={`${-pad} ${-pad} ${VB + pad * 2} ${VB + pad * 2}`}
      width={size}
      height={size}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={
        decorative
          ? undefined
          : gazeMode === "man"
            ? "Ace em SVG. No modo manual, arraste ou use as setas para mover o olhar; 0 centra."
            : "Ace em SVG"
      }
      tabIndex={gazeMode === "man" ? 0 : undefined}
      onKeyDown={gazeMode === "man" ? onKeyDown : undefined}
      style={{
        display: "block",
        maxWidth: "100%",
        height: "auto",
        ...(gazeMode === "man" ? { cursor: "grab", touchAction: "none" as const } : {}),
      }}
    >
      {bodyVisible && (
        <>
          {showRibbon && (
            <defs>
              <clipPath id={`${clipUid}-front`}>
                <rect x={-pad} y={-pad} width={VB + pad * 2} height={CENTER + pad} />
              </clipPath>
              <clipPath id={`${clipUid}-back`}>
                <rect x={-pad} y={CENTER} width={VB + pad * 2} height={CENTER + pad} />
              </clipPath>
            </defs>
          )}
          <g ref={bodyRef} transform={bodyTransform}>
            {showRibbon && ribbonRings.map((ring) => renderRibbon("back", ring))}
            <circle ref={sphereRef} cx={CENTER} cy={CENTER} r={sphereR} fill={color} />
            {paths.map((d, i) => (
              <path key={i} ref={(el) => { pathRefs.current[i] = el; }} d={d} fill="#F1F1F1" />
            ))}
            {showRibbon && ribbonRings.map((ring) => renderRibbon("front", ring))}
          </g>
        </>
      )}
      {thinking && dotsMark.map((dot, i) => (
        <circle key={i} cx={dot.cx} cy={dot.cy} r={dot.r} fill={color} />
      ))}
      {blocked && bangMark && (
        <g fill={color} transform={`rotate(${bangMark.turnDeg} ${CENTER} ${CENTER})`}>
          <path
            d={capsule(bangMark.barW, bangMark.barH)}
            transform={`translate(${CENTER} ${bangMark.barY})`}
          />
          <circle cx={CENTER} cy={bangMark.dotY} r={bangMark.dotR} />
        </g>
      )}
    </svg>
  );
}

export type AceIdleSvgProps = {
  readonly expression?: AceExpressionId;
  readonly color?: string;
  readonly size?: number;
  readonly className?: string;
  readonly decorative?: boolean;
  readonly gazeMode?: AceGazeMode;
  readonly blinkAt?: number;
  readonly blink?: boolean;
  readonly gesture?: "excited" | "sleepy" | null;
  readonly breathe?: boolean;
  readonly still?: boolean;
};

/** Ace parado no idle, com a expressão padrão (normal), na base geométrica do estúdio. */
export function AceIdleSvg({
  expression = "normal",
  color = aceBrandHex.blue,
  size = 32,
  className,
  decorative = true,
  gazeMode = "auto",
  blinkAt = 0,
  blink = true,
  gesture = null,
  breathe = false,
  still = false,
}: AceIdleSvgProps) {
  return (
    <AceStudioSvg
      expression={expression}
      color={color}
      gazeMode={gazeMode}
      gaze={[0, 0]}
      blinkAt={blinkAt}
      pose="ass"
      blink={blink}
      breathe={breathe}
      gesture={gesture}
      state="idle"
      still={still}
      pad={0}
      decorative={decorative}
      size={size}
      className={className}
    />
  );
}
