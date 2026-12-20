import { ScriptError, YuzuhaError } from 'yuzuha';
import { formatLine, useColor } from './term.js';

const TOKEN_ERROR_RE = /invalid or expired authorization token/i;
const AUTH_4004_RE = /authentication failed|\b4004\b/i;
const SINGLE_SECRET_ENVS = ['FLUXER_CLIENT_SECRET', 'BRAPI_TOKEN'] as const;
const LIST_SECRET_ENVS = [
  'CF_API_TOKEN',
  'CLOUDFLARE_API_TOKEN',
  'TAVILY_API_KEY',
  'CEREBRAS_API_KEY',
  'GROQ_API_KEY',
  'NVIDIA_NIM_API_KEY',
  'NVIDIA_API_KEY',
] as const;
const two = (n: number): string => (n < 10 ? `0${n}` : String(n));

export function usage(): string {
  return [
    'Uso:',
    '',
    '  Execução',
    '    npm run dev        sobe com recarga ao vivo (comandos, IA, runtime e .env)',
    '    npm start          sobe sem recarga (produção)',
    '',
    '  Diagnóstico (sem login)',
    '    npm run status     mostra ambiente, IA, painel web e contagem de comandos',
    '    npm run commands   lista todos os comandos agrupados por categoria',
    '    npm run check      confere os comandos',
    '',
    '  Desenvolvimento',
    '    npm run typecheck  confere os tipos TypeScript',
    '    npm test           roda os testes',
  ].join('\n');
}

export function clock(): string {
  const now = new Date();
  return `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
}

export function colorEnabled(): boolean {
  return useColor(process.stdout, process.env);
}

export function redact(text: string): string {
  if (!text) return text;
  const token = process.env.FLUXER_BOT_TOKEN;
  const matches = new Set<string>();
  if (token && text.includes(token)) matches.add(token);
  for (const key of SINGLE_SECRET_ENVS) {
    const value = process.env[key]?.trim();
    if (value && value.length >= 2 && text.includes(value)) matches.add(value);
  }
  for (const key of LIST_SECRET_ENVS) {
    const raw = process.env[key];
    if (!raw) continue;
    for (const part of raw.split(',')) {
      const value = part.trim();
      if (value.length >= 2 && text.includes(value)) matches.add(value);
    }
  }
  if (!matches.size) return text;
  for (const secret of [...matches].sort((a, b) => b.length - a.length)) {
    text = text.replaceAll(secret, secret === token ? '[token]' : '[redacted]');
  }
  return text;
}

export function explain(error: unknown): string {
  let raw: string;
  if (error instanceof ScriptError) {
    raw = error.format();
  } else if (error instanceof YuzuhaError) {
    raw = `${error.code}  ${error.message}`;
  } else if (error instanceof Error) {
    raw = error.message || error.name;
  } else {
    raw = String(error);
  }
  if (TOKEN_ERROR_RE.test(raw)) return 'token recusado. Confira FLUXER_BOT_TOKEN.';
  return raw;
}

export function gatewayDetail(error: unknown): string | null {
  const message = error instanceof Error ? error.message : '';
  if (AUTH_4004_RE.test(message)) return 'token recusado (4004). Confira FLUXER_BOT_TOKEN e reinicie.';
  if (message === 'WebSocket error') return 'conexão perdida. O Fluxer tenta de novo.';
  return null;
}

export function emit(label: string, detail: string): void {
  const stderr = label === 'erro';
  const line = formatLine(clock(), label, redact(detail), useColor(stderr ? process.stderr : process.stdout, process.env));
  if (stderr) console.error(line);
  else console.log(line);
}
