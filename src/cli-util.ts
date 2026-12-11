import { ScriptError, YuzuhaError } from 'yuzuha';
import { formatLine, useColor } from './term.js';

const TOKEN_ERROR_RE = /invalid or expired authorization token/i;
const AUTH_4004_RE = /authentication failed|\b4004\b/i;
const SINGLE_SECRET_ENVS = ['FLUXER_CLIENT_SECRET', 'BRAPI_TOKEN'] as const;
const LIST_SECRET_ENVS = [
  'CF_API_TOKEN',
  'CLOUDFLARE_API_TOKEN',
  'TAVILY_API_KEY',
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
    '    bun run dev        sobe com recarga ao vivo (comandos, IA, runtime e .env)',
    '    bun start          sobe sem recarga (produção)',
    '',
    '  Diagnóstico (sem login)',
    '    bun run status     mostra ambiente, IA, painel web e contagem de comandos',
    '    bun run commands   lista todos os comandos agrupados por categoria',
    '    bun run check      confere os comandos',
    '',
    '  Desenvolvimento',
    '    bun run typecheck  confere os tipos TypeScript',
    '    bun run test       roda os testes',
  ].join('\n');
}

export function clock(): string {
  const now = new Date();
  return `${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
}

export function colorEnabled(): boolean {
  return useColor(process.stdout, process.env);
}

function collectExtraSecrets(env: Readonly<NodeJS.ProcessEnv>): string[] {
  const secrets = new Set<string>();
  for (let i = 0; i < SINGLE_SECRET_ENVS.length; i += 1) {
    const raw = env[SINGLE_SECRET_ENVS[i]!];
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (trimmed.length >= 2) secrets.add(trimmed);
  }
  for (let i = 0; i < LIST_SECRET_ENVS.length; i += 1) {
    const raw = env[LIST_SECRET_ENVS[i]!];
    if (typeof raw !== 'string') continue;
    const parts = raw.split(',');
    for (let j = 0; j < parts.length; j += 1) {
      const trimmed = parts[j]!.trim();
      if (trimmed.length >= 2) secrets.add(trimmed);
    }
  }
  return [...secrets].sort((a, b) => b.length - a.length);
}

export function redact(text: string): string {
  if (!text) return text;
  let out = text;
  const token = process.env.FLUXER_BOT_TOKEN;
  if (token && out.includes(token)) {
    out = out.split(token).join('[token]');
  }
  const extras = collectExtraSecrets(process.env);
  for (let i = 0; i < extras.length; i += 1) {
    const secret = extras[i]!;
    if (out.includes(secret)) {
      out = out.split(secret).join('[redacted]');
    }
  }
  return out;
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
