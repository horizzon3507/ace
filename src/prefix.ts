export const DEFAULT_PREFIX = 'a.';
const WHITESPACE_RE = /\s/;

export function prefix(raw = process.env.PREFIX): string {
  const value = raw?.trim();
  // @external Espaço no prefixo derruba o roteamento do yuzuha em toda mensagem.
  return value && !WHITESPACE_RE.test(value) ? value : DEFAULT_PREFIX;
}
