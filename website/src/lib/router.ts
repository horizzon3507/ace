import { useEffect, useState } from "react";

export type RouteId =
  | "home"
  | "commands"
  | "project"
  | "security"
  | "agent"
  | "dashboard"
  | "docs"
  | "changelog";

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
      hash: "#/dashboard",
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
  }
}

export function useRoute() {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    parseRoute(window.location.hash),
  );

  useEffect(() => {
    const onHashChange = () => {
      const next = parseRoute(window.location.hash);
      setRoute(next);
      if (!next.anchor) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return { route };
}
