import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http';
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

function configuredPort(): number {
  return Number.parseInt(process.env.ACE_DASHBOARD_PORT ?? '', 10) || DEFAULT_PORT;
}

export function createDashboardRequestHandler(
  bridge: BotBridge,
  options?: DashboardHandlerOptions,
): (req: IncomingMessage, res: ServerResponse) => void {
  const staticDir = options?.staticDir === null ? null : path.resolve(options?.staticDir ?? 'website/dist');
  return (req, res) => {
    void handleDashboardRequest(req, res, bridge, staticDir).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { error: 'Erro interno na API do painel.' });
    });
  };
}

export function getDashboardStatus(): DashboardApiStatus {
  const addr = activeServer?.address();
  return {
    enabled: process.env.ACE_DASHBOARD_ENABLED !== '0',
    running: activeServer?.listening ?? false,
    port: addr && typeof addr === 'object' ? addr.port : activePort ?? configuredPort(),
    oauthConfigured: Boolean(getClientSecret()),
  };
}

export function startDashboardApi(
  bridge: BotBridge,
  options?: { readonly port?: number; readonly host?: string; readonly staticDir?: string | null },
): Server | undefined {
  if (activeServer) return activeServer;
  if (process.env.ACE_DASHBOARD_ENABLED === '0') return undefined;

  const port = options?.port ?? configuredPort();
  const host = options?.host ?? (process.env.ACE_DASHBOARD_HOST?.trim() || '127.0.0.1');
  const server = http.createServer(createDashboardRequestHandler(bridge, options));
  function release(): void {
    if (activeServer === server && !server.listening) {
      activeServer = undefined;
      activePort = undefined;
    }
  }
  server.on('error', release);
  server.once('close', release);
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
