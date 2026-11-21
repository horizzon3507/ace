import { useCallback, useEffect, useState } from "react";

export type RouteId = "home" | "commands" | "agent" | "docs" | "changelog";

export type ParsedRoute = {
  readonly page: RouteId;
  readonly docSlug: string;
  readonly hash: string;
};

export const DEFAULT_DOC_SLUG = "inicio";

function normalizeHash(rawHash: string): string {
  const cleaned = rawHash.replace(/^#/, "").trim();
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
    case "changelog":
      return "#/changelog";
    case "docs":
      return `#/docs/${docSlug ?? DEFAULT_DOC_SLUG}`;
  }
}

export function useRoute() {
  const [route, setRoute] = useState<ParsedRoute>(() =>
    parseRoute(typeof window !== "undefined" ? window.location.hash : "#/"),
  );

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = useCallback((href: string) => {
    const next = href.startsWith("#") ? href : `#${href}`;
    if (window.location.hash === next) {
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    window.location.hash = next;
  }, []);

  return { route, navigate };
}
