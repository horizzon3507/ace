import {
  aceEyePaths as projectEyePaths,
  cap,
  stk,
  type AcePoseId,
  type Poly,
} from "./ace-eyes";

export type { AcePoseId } from "./ace-eyes";

export type AceExpressionId =
  | "normal" | "feliz" | "sonolento" | "surpreso" | "pontos"
  | "irritado" | "triste" | "empolgado" | "indiferente" | "erro"
  | "instavel" | "working";

export type AceGazeMode = "auto" | "mouse" | "man";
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

const RU = 0.1282;
const HH = 0.2781;
const HAPPY: readonly (readonly [number, number])[] = [[-0.19, 0.09], [0, -0.12], [0.19, 0.09]];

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
  return projectEyePaths([expressionPolys(ex, -1), expressionPolys(ex, 1)], poseId, g, q, yaw);
}
