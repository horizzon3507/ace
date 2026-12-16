// Espelho TS do brandkit para canvas/TSX que precisam de cor fora de CSS.
// Fonte única: ace-brand.css (primitivas --ace-*) ← assets/brand/03-cores/ace-colors.json.
// Em runtime CSS, prefira var(--ace-*) / getComputedStyle; este objeto é para canvas 2D,
// SVG inline e testes. Bot: src/brand.ts é o espelho numérico (0xaabbcc).

export const aceBrandHex = Object.freeze({
  blue: "#648de5",
  blueDeep: "#2d4780",
  blueLight: "#9eb7e5",
  ink: "#171717",
  eye: "#f1f1f1",
  white: "#ffffff",
  online: "#34b878",
  onlineText: "#1f9e60",
  error: "#e53e3e",
  unstable: "#8c919a",
  canary: "#f5841f",
  canaryDeep: "#a94a0c",
  canaryLight: "#f9c697",
  electric: "#165df5",
} as const);

export type AceBrandHex = typeof aceBrandHex;

/** "ace-blue" | "#648de5" | token de marca do kit → hex; senão, devolve a entrada. */
export function aceHex(token: string): string {
  const key = token.trim().toLowerCase().replace(/^--ace-/, "").replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  const found = (aceBrandHex as Record<string, string>)[key];
  return found ?? token;
}
