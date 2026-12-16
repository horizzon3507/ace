import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { sendJson, SECURITY_HEADERS } from './http.js';

const STATIC_MIME_TYPES: Readonly<Record<string, string>> = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
});

export async function tryServeStatic(
  req: IncomingMessage,
  res: ServerResponse,
  method: string,
  pathname: string,
  staticDir: string | null,
): Promise<boolean> {
  if (!staticDir || (method !== 'GET' && method !== 'HEAD')) return false;
  if (pathname === '/api' || pathname.startsWith('/api/')) return false;

  const indexFile = path.join(staticDir, 'index.html');
  if (!existsSync(indexFile)) return false;

  const rawUrl = req.url || '/';
  const rawPath = rawUrl.split(/[?#]/, 1)[0] || '/';
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    sendJson(res, 400, { error: 'Caminho inválido.' });
    return true;
  }

  if (
    decodedPath.includes('\0') ||
    decodedPath.includes('\\') ||
    decodedPath.split('/').some((seg) => seg === '..') ||
    /(?:^|\/)\.\.(?:\/|$)/.test(rawPath)
  ) {
    sendJson(res, 403, { error: 'Acesso negado.' });
    return true;
  }

  const rootResolved = path.resolve(staticDir);
  const rootPrefix = rootResolved.endsWith(path.sep) ? rootResolved : `${rootResolved}${path.sep}`;
  const relPath = decodedPath.replace(/^\/+/, '');
  const candidate = path.resolve(rootResolved, relPath || 'index.html');
  if (candidate !== rootResolved && !candidate.startsWith(rootPrefix)) {
    sendJson(res, 403, { error: 'Acesso negado.' });
    return true;
  }

  const sendFile = async (filePath: string, cacheControl: string): Promise<boolean> => {
    try {
      const [realRoot, realFile] = await Promise.all([fs.realpath(rootResolved), fs.realpath(filePath)]);
      const realPrefix = realRoot.endsWith(path.sep) ? realRoot : `${realRoot}${path.sep}`;
      if (realFile !== realRoot && !realFile.startsWith(realPrefix)) {
        sendJson(res, 403, { error: 'Acesso negado.' });
        return true;
      }
      const stat = await fs.stat(realFile);
      if (!stat.isFile()) return false;
      const ext = path.extname(realFile).toLowerCase();
      const contentType = STATIC_MIME_TYPES[ext] ?? 'application/octet-stream';
      const body = method === 'HEAD' ? null : await fs.readFile(realFile);
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'content-type': contentType,
        'cache-control': cacheControl,
        'content-length': String(stat.size),
      });
      res.end(body ?? undefined);
      return true;
    } catch {
      return false;
    }
  };

  if (relPath) {
    const ext = path.extname(candidate).toLowerCase();
    const isAssetPath = pathname.startsWith('/assets/');
    const cacheControl =
      isAssetPath && ext !== '.html'
        ? 'public, max-age=31536000, immutable'
        : ext === '.html'
          ? 'no-cache'
          : 'public, max-age=3600';
    if (await sendFile(candidate, cacheControl)) {
      return true;
    }
    if (isAssetPath || (ext !== '' && ext !== '.html')) {
      sendJson(res, 404, { error: 'Arquivo não encontrado.' });
      return true;
    }
  }

  return sendFile(indexFile, 'no-cache');
}

