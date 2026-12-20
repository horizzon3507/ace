import type { IncomingMessage } from 'node:http';
import { DEFAULT_CLIENT_ID, DEFAULT_PORT } from './types.js';

const SAFE_HOST_RE = /^[a-z0-9.\-:\[\]]+$/i;

export function getFluxerWebBase(): string {
  return (process.env.FLUXER_WEB_BASE || 'https://web.fluxer.app').replace(/\/+$/, '');
}

export function getFluxerApiBase(): string {
  return (process.env.FLUXER_API_BASE || 'https://api.fluxer.app/v1').replace(/\/+$/, '');
}

export function getFluxerCdnBase(): string {
  return (process.env.FLUXER_CDN_BASE || 'https://fluxerusercontent.com').replace(/\/+$/, '');
}

export function buildAvatarUrl(userId: string, hash?: string | null): string | null {
  if (!hash) return null;
  const ext = hash.startsWith('a_') ? 'gif' : 'png';
  return `${getFluxerCdnBase()}/avatars/${userId}/${hash}.${ext}?size=128`;
}

export function buildGuildIconUrl(guildId: string, hash?: string | null): string | null {
  if (!hash) return null;
  const ext = hash.startsWith('a_') ? 'gif' : 'png';
  return `${getFluxerCdnBase()}/icons/${guildId}/${hash}.${ext}?size=128`;
}

export function getClientId(): string {
  return process.env.FLUXER_CLIENT_ID?.trim() || DEFAULT_CLIENT_ID;
}

export function getClientSecret(): string {
  return process.env.FLUXER_CLIENT_SECRET?.trim() || '';
}

export function trustsProxy(): boolean {
  const raw = process.env.ACE_DASHBOARD_TRUST_PROXY?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on';
}

function forwardedHeader(req: IncomingMessage, name: 'x-forwarded-proto' | 'x-forwarded-host'): string | undefined {
  if (!trustsProxy()) return undefined;
  return req.headers[name] as string | undefined;
}

function sanitizeProto(raw?: string): 'http' | 'https' {
  const first = raw?.split(',')[0]?.trim().toLowerCase();
  return first === 'https' ? 'https' : 'http';
}

function sanitizeHost(raw?: string): string | null {
  const first = raw?.split(',')[0]?.trim();
  if (!first || !SAFE_HOST_RE.test(first)) return null;
  return first;
}

function requestHost(req?: IncomingMessage): string | null {
  if (!req) return null;
  return (
    sanitizeHost(forwardedHeader(req, 'x-forwarded-host')) ||
    sanitizeHost(req.headers.host)
  );
}

function configuredEntries(raw: string): string[] {
  return raw.split(',').map((entry) => entry.trim()).filter(Boolean);
}

function urlHost(value: string): string | null {
  try {
    return new URL(value).host;
  } catch {
    return null;
  }
}

function selectConfiguredEntry(raw: string, req?: IncomingMessage): string | null {
  const entries = configuredEntries(raw);
  const host = requestHost(req);
  if (host) {
    const match = entries.find((entry) => urlHost(entry) === host);
    if (match) return match;
  }
  return entries[0] ?? null;
}

export function getWebOrigin(req?: IncomingMessage): string {
  const configured = process.env.ACE_DASHBOARD_WEB_ORIGIN?.trim();
  if (configured) {
    const selected = selectConfiguredEntry(configured, req);
    if (selected) return selected.replace(/\/+$/, '');
  }
  if (req) {
    const proto = sanitizeProto(forwardedHeader(req, 'x-forwarded-proto'));
    const host = requestHost(req);
    if (host) return `${proto}://${host}`;
  }
  return 'http://localhost:5173';
}

export function getRedirectUri(req: IncomingMessage): string {
  const configured = process.env.FLUXER_REDIRECT_URI?.trim();
  if (configured) {
    const selected = selectConfiguredEntry(configured, req);
    if (selected) return selected;
  }
  const proto = sanitizeProto(forwardedHeader(req, 'x-forwarded-proto'));
  const host = requestHost(req) || `localhost:${DEFAULT_PORT}`;
  return `${proto}://${host}/api/auth/callback`;
}

export function isSecureRequest(req: IncomingMessage): boolean {
  if (sanitizeProto(forwardedHeader(req, 'x-forwarded-proto')) === 'https') {
    return true;
  }
  return getWebOrigin(req).startsWith('https://');
}

export function isSameOriginMutation(req: IncomingMessage): boolean {
  const expected = getWebOrigin(req);
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    return origin.trim().replace(/\/+$/, '') === expected;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      return new URL(referer).origin === expected;
    } catch {
      return false;
    }
  }
  return false;
}
