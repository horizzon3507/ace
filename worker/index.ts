type AssetsBinding = {
  fetch(request: Request): Promise<Response>;
};

type Env = {
  ASSETS: AssetsBinding;
  ACE_API_ORIGIN?: string;
};

const canonicalHost = 'tryace.site';
const docsHost = 'docs.tryace.site';
const dashHost = 'dash.tryace.site';
const redirectHosts: Record<string, true> = {
  'ace.hory.one': true,
  'www.tryace.site': true,
};
const dashPaths: Record<string, true> = {
  '/dashboard': true,
  '/console': true,
  '/dash': true,
};

function subdomainRedirect(url: URL): Response | null {
  const path = url.pathname.length > 1 && url.pathname.endsWith('/')
    ? url.pathname.slice(0, -1)
    : url.pathname;
  let hostname: string | null = null;
  if (Object.hasOwn(dashPaths, path)) hostname = dashHost;
  else if (path === '/docs') hostname = docsHost;
  if (!hostname) return null;
  const target = new URL(url.toString());
  target.hostname = hostname;
  target.protocol = 'https:';
  target.port = '';
  target.pathname = '/';
  return Response.redirect(target.toString(), 308);
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const isLegacyHost = Object.hasOwn(redirectHosts, url.hostname);
    if (url.hostname === canonicalHost || isLegacyHost) {
      const alias = subdomainRedirect(url);
      if (alias) return alias;
    }
    if (isLegacyHost) {
      url.hostname = canonicalHost;
      url.protocol = 'https:';
      url.port = '';
      return Response.redirect(url.toString(), 308);
    }
    const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
    if (!isApi) return env.ASSETS.fetch(request);

    const origin = env.ACE_API_ORIGIN?.trim();
    if (!origin) return jsonError('ACE_API_ORIGIN não configurado no Worker.', 500);

    const target = new URL(`${url.pathname}${url.search}`, origin);
    const headers = new Headers(request.headers);
    headers.delete('host');
    const clientIp = request.headers.get('cf-connecting-ip');
    if (clientIp) {
      const forwardedFor = headers.get('x-forwarded-for');
      headers.set('x-forwarded-for', forwardedFor ? `${forwardedFor}, ${clientIp}` : clientIp);
    }
    headers.set('x-forwarded-proto', url.protocol.replace(':', ''));
    headers.set('x-forwarded-host', url.host);

    let upstream: Response;
    try {
      upstream = await fetch(target, {
        method: request.method,
        headers,
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
        redirect: 'manual',
      });
    } catch {
      return jsonError('Não foi possível falar com a API do bot.', 502);
    }

    const responseHeaders = new Headers(upstream.headers);
    const getSetCookie = (upstream.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
    const cookies = typeof getSetCookie === 'function' ? getSetCookie.call(upstream.headers) : [];
    if (cookies.length > 0) {
      responseHeaders.delete('set-cookie');
      for (const cookie of cookies) responseHeaders.append('set-cookie', cookie);
    }
    const location = responseHeaders.get('location');
    if (location) {
      try {
        const parsed = new URL(location, target);
        if (parsed.origin === new URL(origin).origin) {
          responseHeaders.set('location', `${parsed.pathname}${parsed.search}${parsed.hash}`);
        }
      } catch {
      }
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  },
};
