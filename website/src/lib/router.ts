import { useEffect, useRef, useState } from "react";

export const MAIN_HOST = "tryace.site";
export const DOCS_HOST = "docs.tryace.site";
export const DASH_HOST = "dash.tryace.site";
export const MAIN_ORIGIN = `https://${MAIN_HOST}`;
export const DOCS_ORIGIN = `https://${DOCS_HOST}`;
export const DASH_ORIGIN = `https://${DASH_HOST}`;

export type RouteId =
  | "home"
  | "commands"
  | "project"
  | "agent"
  | "dashboard"
  | "docs"
  | "changelog"
  | "uitests";

export type ParsedRoute = {
  readonly page: RouteId;
  readonly docSlug: string;
  readonly anchor: string;
  readonly hash: string;
};

export const DEFAULT_DOC_SLUG = "inicio";

const HOME_ANCHORS: readonly string[] = [
  "recursos",
  "duvidas",
  "demonstracao",
];

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeHash(rawHash: string): string {
  const withoutHash = rawHash.replace(/^#/, "").trim();
  const queryIdx = withoutHash.indexOf("?");
  const cleaned = (queryIdx === -1 ? withoutHash : withoutHash.slice(0, queryIdx)).trim();
  if (!cleaned || cleaned === "/") return "/";
  return cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
}

function currentHostname(hostname?: string): string {
  return hostname ?? (typeof window !== "undefined" ? window.location.hostname : "");
}

function isTryAceHost(hostname: string): boolean {
  return hostname === MAIN_HOST || hostname === DOCS_HOST || hostname === DASH_HOST;
}

export function parseRoute(rawHash: string, hostname?: string): ParsedRoute {
  const path = normalizeHash(rawHash);
  const host = currentHostname(hostname);
  if (path === "/" && host === DOCS_HOST) {
    return {
      page: "docs",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: `#/docs/${DEFAULT_DOC_SLUG}`,
    };
  }
  if (path === "/" && host === DASH_HOST) {
    return {
      page: "dashboard",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: "#/dashboard",
    };
  }
  const segments = path.split("/").filter(Boolean);
  const head = safeDecode(segments[0] ?? "").toLowerCase();
  const rest = (anchor: string): ParsedRoute => ({
    page: "home",
    docSlug: DEFAULT_DOC_SLUG,
    anchor,
    hash: anchor ? `#/${anchor}` : "#/",
  });

  if (head === "comandos") {
    return {
      page: "commands",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: "#/comandos",
    };
  }
  if (head === "projeto") {
    return {
      page: "project",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: "#/projeto",
    };
  }
  if (head === "agente") {
    return {
      page: "agent",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: "#/agente",
    };
  }
  if (head === "dashboard" || head === "painel" || head === "console" || head === "dash") {
    return {
      page: "dashboard",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: rawHash,
    };
  }
  if (head === "changelog") {
    return {
      page: "changelog",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: "#/changelog",
    };
  }
  if (head === "uitests") {
    return {
      page: "uitests",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: "#/uitests",
    };
  }
  if (head === "docs") {
    const rawSlug = safeDecode(segments[1] ?? "").toLowerCase() || DEFAULT_DOC_SLUG;
    const slug = rawSlug === "privacidade" ? "termos" : rawSlug;
    return {
      page: "docs",
      docSlug: slug,
      anchor: "",
      hash: `#/docs/${slug}`,
    };
  }
  if (HOME_ANCHORS.includes(head)) {
    return rest(head);
  }
  return rest("");
}

function hashForRoute(page: RouteId, docSlug?: string): string {
  switch (page) {
    case "home":
      return "#/";
    case "commands":
      return "#/comandos";
    case "project":
      return "#/projeto";
    case "agent":
      return "#/agente";
    case "dashboard":
      return "#/dashboard";
    case "changelog":
      return "#/changelog";
    case "docs":
      return `#/docs/${docSlug ?? DEFAULT_DOC_SLUG}`;
    case "uitests":
      return "#/uitests";
  }
}

export function hashHref(rawHash: string, hostname?: string): string {
  const hash = rawHash.startsWith("#") ? rawHash : `#${rawHash}`;
  const host = currentHostname(hostname);
  if (!isTryAceHost(host)) return hash;
  if (
    hash.startsWith("#/dashboard") ||
    hash.startsWith("#/painel") ||
    hash.startsWith("#/console") ||
    hash.startsWith("#/dash")
  ) {
    return host === DASH_HOST ? hash : `${DASH_ORIGIN}/${hash}`;
  }
  if (hash.startsWith("#/docs")) {
    return host === DOCS_HOST ? hash : `${DOCS_ORIGIN}/${hash}`;
  }
  return host === MAIN_HOST ? hash : `${MAIN_ORIGIN}/${hash}`;
}

export function routeHref(page: RouteId, docSlug?: string, hostname?: string): string {
  return hashHref(hashForRoute(page, docSlug), hostname);
}

export function hostRedirect(route: ParsedRoute, hostname?: string): string | null {
  const host = currentHostname(hostname);
  if (!isTryAceHost(host)) return null;
  if (route.page === "docs") {
    return host === DOCS_HOST ? null : `${DOCS_ORIGIN}/${hashHref(route.hash, DOCS_HOST)}`;
  }
  if (route.page === "dashboard") {
    return host === DASH_HOST ? null : `${DASH_ORIGIN}/${hashHref(route.hash, DASH_HOST)}`;
  }
  return host === MAIN_HOST ? null : `${MAIN_ORIGIN}/${hashHref(route.hash, MAIN_HOST)}`;
}

export type RouteGuard = (next: ParsedRoute) => boolean;

export function useRoute() {
  const guard = useRef<RouteGuard | null>(null);
  const [route, setRoute] = useState<ParsedRoute>(() =>
    parseRoute(window.location.hash, window.location.hostname),
  );
  const routeRef = useRef(route);
  const lastOutsideRef = useRef<string | null>(
    route.page === "docs" ? null : route.hash,
  );
  const lastUrl = useRef(window.location.href);

  useEffect(() => {
    const redirect = hostRedirect(route, window.location.hostname);
    if (redirect) window.location.replace(redirect);
  }, [route.page, route.docSlug, route.hash]);

  useEffect(() => {
    const onHashChange = (event: HashChangeEvent) => {
      const next = parseRoute(window.location.hash, window.location.hostname);
      if (guard.current && !guard.current(next)) {
        history.replaceState(history.state, "", event.oldURL || lastUrl.current);
        return;
      }
      const previousRoute = routeRef.current;
      if (next.page !== "docs") {
        lastOutsideRef.current = next.hash;
      } else if (previousRoute.page !== "docs") {
        lastOutsideRef.current = previousRoute.hash;
      }
      lastUrl.current = window.location.href;
      routeRef.current = next;
      setRoute(next);
      if (!next.anchor) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const exitDocs = () => {
    const target = lastOutsideRef.current ?? routeHref("home");
    if (/^https?:\/\//i.test(target)) window.location.assign(target);
    else window.location.hash = target;
  };

  return { route, guard, exitDocs };
}
