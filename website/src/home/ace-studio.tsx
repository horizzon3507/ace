import { useEffect, useId, useRef, useState } from "react";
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

export const ACE_WORKING_EXPRESSION_ID = "working" as const satisfies AceExpressionId;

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
  normal: "Padrão; avatar; resposta neutra",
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

function rot(x0: number, y0: number, z0: number, a: number, b: number, c: number): [number, number, number] {
  let x = x0; let y = y0; let z = z0;
  let t = x * Math.cos(c) - y * Math.sin(c); y = x * Math.sin(c) + y * Math.cos(c); x = t;
  t = x * Math.cos(a) + z * Math.sin(a); z = -x * Math.sin(a) + z * Math.cos(a); x = t;
  t = y * Math.cos(b) - z * Math.sin(b); z = y * Math.sin(b) + z * Math.cos(b); y = t;
  return [x, y, z];
}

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

export function aceEyePaths(
  ex: AceExpressionId,
  poseId: AcePoseId,
  g: readonly [number, number],
  q = 1,
  yaw = 0,
): string[] {
  const pose = POSE[poseId];
  const P: readonly [number, number, number] = [pose[0] + yaw + g[0] * 0.45, pose[1] - g[1] * 0.4, pose[2]];
  const paths: string[] = [];
  for (const s of [-1, 1]) {
    for (const poly of ACE_EXPRESSIONS[ex](s)) {
      let d = "";
      let n = 0;
      for (const [du, dv] of poly) {
        const u = s * U0 + du;
        const v = dv * q;
        const [x, y, z] = rot(Math.sin(u) * Math.cos(v), Math.sin(v), Math.cos(u) * Math.cos(v), P[0], P[1], P[2]);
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
  /** Estado do bot: thinking/blocked cedem o corpo à marca; working/done vestem fitas. */
  readonly state?: AceStudioState;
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
  state = "idle",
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
  const propsRef = useRef({ expression, color, pose, blink, breathe, blinkAt, blinkHeld, gesture, state });
  const gazeChangeRef = useRef(onGazeChange);
  gazeRef.current = gaze;
  modeRef.current = gazeMode;
  gazeChangeRef.current = onGazeChange;
  propsRef.current = { expression, color, pose, blink, breathe, blinkAt, blinkHeld, gesture, state };

  const [frame, setFrame] = useState<{
    g: readonly [number, number];
    k: number;
    sc: number;
    t: number;
    exprAge: number;
    gestureAge: number;
    ribbonWeight: number;
    ribbonSweep: number;
    swell: number;
    still: boolean;
  }>({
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

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const st = stateRef.current;
    let rafId = 0;
    let alive = true;
    let visible = true;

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

    // Pausa quando o palco sai da tela (economiza bateria/CPU em páginas longas).
    const intersectionObserver = new IntersectionObserver(
      (entries) => { visible = entries[0]?.isIntersecting ?? true; },
      { threshold: 0.05 },
    );
    intersectionObserver.observe(svg);

    const tick = (ms: number) => {
      if (!alive) return;
      const t = ms / 1000;
      const dt = Math.min(0.05, st.last === 0 ? 0.016 : t - st.last);
      st.last = t;
      const g = gazeRef.current;
      if (modeRef.current === "auto") st.tgt = [Math.sin(t * 0.6) * 0.85, Math.cos(t * 0.43) * 0.55];
      else if (modeRef.current === "man") st.tgt = [g[0], g[1]];
      for (let i = 0; i < 2; i += 1) {
        st.v[i]! += (70 * (st.tgt[i]! - st.g[i]!) - 13 * st.v[i]!) * dt;
        st.g[i]! += st.v[i]! * dt;
      }
      if (t > st.nb) { st.bt = t; st.nb = t + 3 + Math.random() * 3; }
      const p = propsRef.current;
      // Piscada: automática (3–6s), forçada (blinkAt novo) ou segurada (blinkHeld).
      const forced = p.blinkAt > 0 ? Math.max(0, 1 - (performance.now() - p.blinkAt) / 220) : 0;
      const auto = p.blink && t - st.bt < 0.2 ? 0.5 - 0.5 * Math.cos((TAU * (t - st.bt)) / 0.2) : 0;
      const k = p.blinkHeld ? 1 : Math.max(forced, auto);
      const sc = p.breathe ? 1 + 0.014 * Math.sin(t * 1.6) : 1;
      if (st.lastState !== p.state) {
        st.lastState = p.state;
        st.stateBorn = t;
      }
      if (st.lastExpression !== p.expression) {
        st.lastExpression = p.expression;
        st.expressionBorn = t;
      }
      if (st.lastGesture !== p.gesture) {
        st.lastGesture = p.gesture;
        st.gestureBorn = t;
      }
      const age = t - st.stateBorn;
      const workingRibbon =
        p.state === "working" && !reduce ? aceRoundWorkingRibbon(WORKING_RIBBON_SEED, age) : null;
      const doneRibbon =
        p.state === "done" && !reduce ? aceRoundDoneRibbon(WORKING_RIBBON_SEED, age) : null;
      const ribbon = workingRibbon ?? doneRibbon;
      if (visible || reduce) {
        setFrame({
          g: reduce ? [0, 0] : [st.g[0]!, st.g[1]!],
          k,
          sc,
          t,
          exprAge: t - st.expressionBorn,
          gestureAge: t - st.gestureBorn,
          ribbonWeight: ribbon?.weight ?? 0,
          ribbonSweep: ribbon?.sweep ?? 0,
          swell: doneRibbon?.swell ?? 0,
          still: reduce,
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      svg.removeEventListener("pointerdown", onPointerDown);
      svg.removeEventListener("pointermove", onDragMove);
      svg.removeEventListener("pointerup", onPointerUp);
      svg.removeEventListener("pointercancel", onPointerUp);
      intersectionObserver.disconnect();
    };
  }, []);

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
        // Olhos dão voltas em torno da esfera: somem atrás e voltam.
        yaw = frame.ribbonSweep / 3;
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
    } else if (gesture === "sleepy") {
      roll = 6 + 1.4 * Math.sin((TAU * t) / 6);
      lift = -0.2 * (1 - Math.cos((TAU * t) / 5));
      eyeNarrow = 0.45;
    } else if (expression === "feliz") {
      // Feliz fica no lugar: os olhos dão uma volta completa em torno da esfera,
      // começando e terminando na pose signature.
      yaw = spin360(frame.exprAge, 2.4);
    }
  }
  const paths = aceEyePaths(expression, pose, eyeGaze, (1 - 0.93 * frame.k) * eyeNarrow, yaw);
  const radiusScale = state === "done" ? frame.sc * donePulse : frame.sc;
  const sphereR = SPHERE_R * radiusScale;
  const showRibbon = (state === "working" || state === "done") && frame.ribbonWeight > 0.01;
  const bodyTransform = `translate(${CENTER} ${CENTER + lift}) rotate(${roll} ${CENTER} ${CENTER}) scale(${sx} ${sy}) translate(${-CENTER} ${-CENTER})`;

  const dotsMark = thinking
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

  const bangMark = (() => {
    if (!blocked) return null;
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
    return {
      barW,
      barH,
      dotR,
      barY: CENTER - total / 2 + barH / 2 + lift,
      dotY: CENTER + total / 2 - dotR + lift * 0.45,
      turnDeg: (turn * 180) / Math.PI,
    };
  })();

  const ribbonScale = `translate(${CENTER} ${CENTER}) scale(${radiusScale}) translate(${-CENTER} ${-CENTER})`;
  const sweepDeg = (frame.ribbonSweep * 180) / Math.PI;
  const ribbonRings =
    state === "done"
      ? [-32, 0, 32].map((tilt, idx) => ({ tilt, count: 3, idx }))
      : [{ tilt: 0, count: WORKING_RIBBON_COUNT, idx: 0 }];
  const renderRibbon = (
    side: "front" | "back",
    ring: { readonly tilt: number; readonly count: number; readonly idx: number },
  ) => (
    <g key={`${side}-${ring.idx}`} clipPath={`url(#${clipUid}-${side})`} opacity={frame.ribbonWeight}>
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
      viewBox={`${-VIEW_PAD} ${-VIEW_PAD} ${VB + VIEW_PAD * 2} ${VB + VIEW_PAD * 2}`}
      width={size}
      height={size}
      role="img"
      aria-label={
        gazeMode === "man"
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
                <rect x={-VIEW_PAD} y={-VIEW_PAD} width={VB + VIEW_PAD * 2} height={CENTER + VIEW_PAD} />
              </clipPath>
              <clipPath id={`${clipUid}-back`}>
                <rect x={-VIEW_PAD} y={CENTER} width={VB + VIEW_PAD * 2} height={CENTER + VIEW_PAD} />
              </clipPath>
            </defs>
          )}
          <g transform={bodyTransform}>
            {showRibbon && ribbonRings.map((ring) => renderRibbon("back", ring))}
            <circle cx={CENTER} cy={CENTER} r={sphereR} fill={color} />
            {paths.map((d, i) => (
              <path key={i} d={d} fill="#F1F1F1" />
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
