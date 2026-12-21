import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { trustsProxy } from './env.js';

export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
});

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 40;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function clearDashboardRateLimits(): void {
  rateBuckets.clear();
}

export function checkRateLimit(req: IncomingMessage, bucketKey: string): boolean {
  const now = Date.now();
  const ip =
    (trustsProxy() ? (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() : undefined) ||
    req.socket.remoteAddress ||
    'unknown';
  const key = `${bucketKey}:${ip}`;
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    const replacingExpired = entry !== undefined;
    if (entry) rateBuckets.delete(key);
    for (const [oldestKey, oldest] of rateBuckets) {
      if (oldest.resetAt > now) break;
      rateBuckets.delete(oldestKey);
    }
    if (!replacingExpired && rateBuckets.size >= 2_000) return false;
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookies(req: IncomingMessage): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      continue;
    }
  }
  return out;
}

export function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string | string[]>,
): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(payload);
}

export function sendRedirect(res: ServerResponse, location: string, cookies?: string[]): void {
  const headers: Record<string, string | string[]> = {
    ...SECURITY_HEADERS,
    location,
    'cache-control': 'no-store',
  };
  if (cookies && cookies.length > 0) headers['set-cookie'] = cookies;
  res.writeHead(302, headers);
  res.end();
}

export function cookieHeader(name: string, value: string, maxAgeSec: number, secure = false): string {
  const securePart = secure ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${securePart}; Max-Age=${maxAgeSec}`;
}

export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > 64 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(buf);
  }
  if (!total) return {};
  const text = (chunks.length === 1 ? chunks[0]! : Buffer.concat(chunks, total)).toString('utf8').trim();
  return text ? JSON.parse(text) : {};
}
