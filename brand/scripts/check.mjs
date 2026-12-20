import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const tokens = JSON.parse(readFileSync(join(root, "brand/tokens.json"), "utf8"));
const errors = [];

const hex = (value) => value.toLowerCase();
const expect = (label, actual, expected) => {
  if (hex(actual) !== hex(expected)) errors.push(`${label}: ${actual} ≠ ${expected}`);
};

const primitives = {
  blue: tokens.character.core.aceBlue.hex,
  blueDeep: tokens.character.core.aceBlueDeep.hex,
  blueLight: tokens.character.core.aceBlueLight.hex,
  ink: tokens.character.core.ink.hex,
  eye: tokens.character.core.eye.hex,
  white: tokens.character.core.white.hex,
  online: tokens.character.states.online.hex,
  onlineText: tokens.character.states.onlineText.hex,
  error: tokens.character.states.error.hex,
  unstable: tokens.character.states.unstable.hex,
  canary: tokens.character.canary.canary.hex,
  canaryDeep: tokens.character.canary.canaryDeep.hex,
  canaryLight: tokens.character.canary.canaryLight.hex,
  electric: tokens.ui.electric.hex,
  canaryDeprecated: tokens.character.deprecatedCanary.canary.hex,
  warning: tokens.ui.warning.hex,
  warningLight: tokens.ui.warning.light,
};

const css = readFileSync(join(root, "website/src/brand/ace-brand.css"), "utf8");
for (const [key, value] of Object.entries(primitives)) {
  const token = `--ace-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
  const match = css.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) errors.push(`ace-brand.css: ${token} ausente`);
  else expect(`ace-brand.css ${token}`, match[1], value);
}

const ts = readFileSync(join(root, "website/src/brand/ace-brand.ts"), "utf8");
for (const [key, value] of Object.entries(primitives)) {
  const match = ts.match(new RegExp(`${key}:\\s*"(#[0-9a-fA-F]{6})"`));
  if (!match) errors.push(`ace-brand.ts: ${key} ausente`);
  else expect(`ace-brand.ts ${key}`, match[1], value);
}

const bot = readFileSync(join(root, "src/brand.ts"), "utf8");
const botKeys = {
  primary: "blue",
  primaryDeep: "blueDeep",
  primaryLight: "blueLight",
  eyes: "eye",
  background: "ink",
  online: "online",
  onlineText: "onlineText",
  error: "error",
  unstable: "unstable",
  canary: "canary",
  canaryDeprecated: "canaryDeprecated",
};
for (const [key, primitive] of Object.entries(botKeys)) {
  const match = bot.match(new RegExp(`${key}:\\s*0x([0-9a-fA-F]{6})`));
  if (!match) errors.push(`src/brand.ts: ${key} ausente`);
  else expect(`src/brand.ts ${key}`, `#${match[1]}`, primitives[primitive]);
}

const kit = JSON.parse(readFileSync(join(root, "brand/kit/03-cores/ace-colors.json"), "utf8"));
const kitNames = {
  "Ace Blue": "blue",
  "Ace Blue Deep": "blueDeep",
  "Ace Blue Light": "blueLight",
  Ink: "ink",
  "Ace Eye": "eye",
  White: "white",
  Online: "online",
  "Online Text": "onlineText",
  Error: "error",
  Unstable: "unstable",
};
for (const entry of kit.cores) {
  const key = kitNames[entry.nome];
  if (!key) errors.push(`kit ace-colors.json: cor desconhecida ${entry.nome}`);
  else expect(`kit ace-colors.json ${entry.nome}`, entry.hex, primitives[key]);
}

const canary = JSON.parse(readFileSync(join(root, "brand/kit/canary-electric/03-cores/ace-colors.json"), "utf8"));
const canaryNames = {
  "Canary Electric": "canary",
  "Canary Deep": "canaryDeep",
  "Canary Light": "canaryLight",
  Ink: "ink",
  "Ace Eye": "eye",
  White: "white",
  Online: "online",
  "Online Text": "onlineText",
  Error: "error",
  Unstable: "unstable",
};
for (const entry of canary.cores) {
  const key = canaryNames[entry.nome];
  if (!key) errors.push(`kit canary ace-colors.json: cor desconhecida ${entry.nome}`);
  else expect(`kit canary ace-colors.json ${entry.nome}`, entry.hex, primitives[key]);
}

expect("Ace Canary Electric", primitives.canary, primitives.electric);
expect("gradiente Canary início", tokens.character.gradients.canary.from, "#ECF2FD");
expect("gradiente Canary fim", tokens.character.gradients.canary.to, primitives.electric);
for (const name of Object.keys(canaryNames)) {
  if (!canary.cores.some((entry) => entry.nome === name)) errors.push(`kit ativo: ${name} ausente`);
}
const gradient = css.match(/--ace-grad-canary:\s*([^;]+);/);
if (gradient?.[1].toLowerCase() !== tokens.ui.gradients.canary.css.toLowerCase()) errors.push("gradiente Canary CSS desatualizado");
const badges = readFileSync(join(root, "website/src/brand/ace-ui/components.css"), "utf8");
if (badges.split("\n").some((line) => line.includes('data-variant="warn"') && line.includes("var(--ace-canary"))) errors.push("aviso da UI não pode depender da identidade Canary");
if (tokens.character.deprecatedCanary.deprecated !== true) errors.push("Canary Orange precisa continuar deprecated");
const legacy = JSON.parse(readFileSync(join(root, "brand/kit/canary/03-cores/ace-colors.json"), "utf8"));
for (const entry of legacy.cores) {
  const key = entry.nome === "Canary Orange" ? "canary" : entry.nome === "Canary Deep" ? "canaryDeep" : entry.nome === "Canary Light" ? "canaryLight" : undefined;
  if (key) expect(`kit deprecated ${entry.nome}`, entry.hex, tokens.character.deprecatedCanary[key].hex);
}
for (const name of ["ace-bot", "ace-website"]) {
  const copy = JSON.parse(readFileSync(join(root, `brand/skills/${name}/assets/tokens.json`), "utf8"));
  if (JSON.stringify(copy) !== JSON.stringify(tokens)) errors.push(`tokens da skill ${name} estão desatualizados`);
}

if (errors.length) {
  console.error(`brand:check falhou (${errors.length}):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log("brand:check ok — tokens, CSS, TS, bot e kit concordam.");
