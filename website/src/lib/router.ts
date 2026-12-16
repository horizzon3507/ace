import { useEffect, useRef, useState } from "react";

export type RouteId =
  | "home"
  | "commands"
  | "project"
  | "security"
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

export const HOME_ANCHORS: readonly string[] = [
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

export function parseRoute(rawHash: string): ParsedRoute {
  const path = normalizeHash(rawHash);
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
  if (head === "seguranca" || head === "segurança") {
    return {
      page: "security",
      docSlug: DEFAULT_DOC_SLUG,
      anchor: "",
      hash: "#/seguranca",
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
  if (head === "dashboard" || head === "painel") {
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
    const slug = safeDecode(segments[1] ?? "").toLowerCase() || DEFAULT_DOC_SLUG;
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

export function routeHref(page: RouteId, docSlug?: string): string {
  switch (page) {
    case "home":
      return "#/";
    case "commands":
      return "#/comandos";
    case "project":
      return "#/projeto";
    case "security":
      return "#/seguranca";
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

export type RouteGuard = (next: ParsedRoute) => boolean;

export function useRoute() {
  const guard = useRef<RouteGuard | null>(null);
  const [route, setRoute] = useState<ParsedRoute>(() =>
    parseRoute(window.location.hash),
  );
  const routeRef = useRef(route);
  const lastOutsideRef = useRef<string | null>(
    route.page === "docs" ? null : route.hash,
  );
  const lastUrl = useRef(window.location.href);

  useEffect(() => {
    const onHashChange = (event: HashChangeEvent) => {
      const next = parseRoute(window.location.hash);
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
    window.location.hash = lastOutsideRef.current ?? routeHref("home");
  };

  return { route, guard, exitDocs };
}
