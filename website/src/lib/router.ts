import { useEffect, useState } from "react";

export type RouteId =
  | "home"
  | "commands"
  | "agent"
  | "dashboard"
  | "docs"
  | "changelog";

export type ParsedRoute = {
  readonly page: RouteId;
  readonly docSlug: string;
  readonly hash: string;
};

export const DEFAULT_DOC_SLUG = "inicio";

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
  const head = segments[0]?.toLowerCase() ?? "";

  if (head === "comandos") {
    return { page: "commands", docSlug: DEFAULT_DOC_SLUG, hash: "#/comandos" };
  }
  if (head === "agente") {
    return { page: "agent", docSlug: DEFAULT_DOC_SLUG, hash: "#/agente" };
  }
  if (head === "dashboard" || head === "painel") {
    return { page: "dashboard", docSlug: DEFAULT_DOC_SLUG, hash: "#/dashboard" };
  }
  if (head === "changelog") {
    return { page: "changelog", docSlug: DEFAULT_DOC_SLUG, hash: "#/changelog" };
  }
  if (head === "docs") {
    const slug = segments[1]?.toLowerCase() || DEFAULT_DOC_SLUG;
    return { page: "docs", docSlug: slug, hash: `#/docs/${slug}` };
  }
  return { page: "home", docSlug: DEFAULT_DOC_SLUG, hash: "#/" };
}

export function routeHref(page: RouteId, docSlug?: string): string {
  switch (page) {
    case "home":
      return "#/";
    case "commands":
      return "#/comandos";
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
      setRoute(parseRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return { route };
}
