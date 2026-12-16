import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { getClientSecret } from './dashboard/env.js';
import { sendJson } from './dashboard/http.js';
import { handleDashboardRequest } from './dashboard/routes.js';
import { DEFAULT_PORT, type BotBridge, type DashboardApiStatus, type DashboardHandlerOptions } from './dashboard/types.js';

export { clearDashboardSessionsCache } from './dashboard/sessions.js';
export type {
  BotBridge,
  DashboardApiStatus,
  DashboardBotInfo,
  DashboardBotStatus,
  DashboardChannel,
  DashboardGuildSummary,
  DashboardHandlerOptions,
  DashboardRole,
  DashboardUser,
} from './dashboard/types.js';

let activeServer: Server | undefined;
let activePort: number | undefined;

export function createDashboardRequestHandler(
  bridge: BotBridge,
  options?: DashboardHandlerOptions,
): (req: IncomingMessage, res: ServerResponse) => void {
  const staticDir =
    options?.staticDir === null
      ? null
      : path.resolve(options?.staticDir ?? path.resolve(process.cwd(), 'website/dist'));
  return (req, res) => {
    void handleDashboardRequest(req, res, bridge, staticDir).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { error: 'Erro interno na API do painel.' });
    });
  };
}

export function getDashboardStatus(): DashboardApiStatus {
  const enabled = process.env.ACE_DASHBOARD_ENABLED !== '0';
  const envPort = Number.parseInt(process.env.ACE_DASHBOARD_PORT || String(DEFAULT_PORT), 10) || DEFAULT_PORT;
  let port = activePort ?? envPort;
  if (activeServer?.listening) {
    const addr = activeServer.address();
    if (addr && typeof addr === 'object') {
      port = (addr as AddressInfo).port;
    }
  }
  return {
    enabled,
    running: Boolean(activeServer && activeServer.listening),
    port,
    oauthConfigured: Boolean(getClientSecret()),
  };
}

export function startDashboardApi(
  bridge: BotBridge,
  options?: { readonly port?: number; readonly host?: string; readonly staticDir?: string | null },
): Server | undefined {
  if (activeServer) return activeServer;
  if (process.env.ACE_DASHBOARD_ENABLED === '0') return undefined;

  const port =
    options?.port !== undefined
      ? options.port
      : Number.parseInt(process.env.ACE_DASHBOARD_PORT || String(DEFAULT_PORT), 10) || DEFAULT_PORT;
  const host = options?.host ?? '127.0.0.1';
  const server = http.createServer(
    createDashboardRequestHandler(
      bridge,
      options?.staticDir !== undefined ? { staticDir: options.staticDir } : undefined,
    ),
  );

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && activeServer === server) {
      activeServer = undefined;
      activePort = undefined;
    }
  });
  server.on('listening', () => {
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      activePort = (addr as AddressInfo).port;
    }
  });
  server.on('close', () => {
    if (activeServer === server) {
      activeServer = undefined;
      activePort = undefined;
    }
  });
  server.listen(port, host);
  activeServer = server;
  activePort = port;
  return server;
}

export function stopDashboardApi(): Promise<void> {
  if (!activeServer) return Promise.resolve();
  const server = activeServer;
  activeServer = undefined;
  activePort = undefined;
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections?.();
  });
}
