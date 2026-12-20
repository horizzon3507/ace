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

const CENTER = 50;
const SPHERE_R = 44;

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
