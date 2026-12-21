import assert from "node:assert/strict";
import test from "node:test";
import { DASH_HOST, DEFAULT_DOC_SLUG, DOCS_HOST, MAIN_HOST, hashHref, hostRedirect, parseRoute, routeHref } from "../../src/lib/router";

test("route parsing canonicalizes pages, docs, aliases, and home anchors", () => {
  assert.deepEqual(parseRoute(""), {
    page: "home", docSlug: DEFAULT_DOC_SLUG, anchor: "", hash: "#/",
  });
  assert.deepEqual(parseRoute("#/DOCS/Prefixo?ignored=true"), {
    page: "docs", docSlug: "prefixo", anchor: "", hash: "#/docs/prefixo",
  });
  assert.equal(parseRoute("#recursos").hash, "#/recursos");
  assert.equal(parseRoute("#/painel/servidor/logs").page, "dashboard");
  assert.equal(parseRoute("#/painel/servidor/logs").hash, "#/painel/servidor/logs");
  assert.equal(routeHref("docs", "marca"), "#/docs/marca");
});

test("route parsing survives malformed escapes and extra segments", () => {
  assert.equal(parseRoute("#/docs/%E0%A4%A").docSlug, "%e0%a4%a");
  assert.equal(parseRoute("#/docs/inicio/ignored").docSlug, "inicio");
  assert.equal(parseRoute("#/docs/privacidade").docSlug, "termos");
  assert.equal(parseRoute("#/unknown/path").page, "home");
});

test("dedicated subdomains open docs and dashboard and keep links on their host", () => {
  assert.deepEqual(parseRoute("", DOCS_HOST), {
    page: "docs", docSlug: DEFAULT_DOC_SLUG, anchor: "", hash: "#/docs/inicio",
  });
  assert.equal(parseRoute("", DASH_HOST).page, "dashboard");
  assert.equal(parseRoute("#/docs/marca", DOCS_HOST).docSlug, "marca");
  assert.equal(parseRoute("#/dashboard/123/ai", DASH_HOST).page, "dashboard");
  assert.equal(parseRoute("#/console").page, "dashboard");
  assert.equal(parseRoute("#/dash").page, "dashboard");
  assert.equal(hostRedirect(parseRoute("#/console"), MAIN_HOST), "https://dash.tryace.site/#/console");
  assert.equal(routeHref("docs", "marca", MAIN_HOST), "https://docs.tryace.site/#/docs/marca");
  assert.equal(routeHref("docs", "marca", DOCS_HOST), "#/docs/marca");
  assert.equal(routeHref("dashboard", undefined, MAIN_HOST), "https://dash.tryace.site/#/dashboard");
  assert.equal(routeHref("dashboard", undefined, DASH_HOST), "#/dashboard");
  assert.equal(routeHref("home", undefined, DOCS_HOST), "https://tryace.site/#/");
  assert.equal(hashHref("#/dashboard/123/ai", DOCS_HOST), "https://dash.tryace.site/#/dashboard/123/ai");
  assert.equal(hostRedirect(parseRoute("#/docs/marca"), MAIN_HOST), "https://docs.tryace.site/#/docs/marca");
  assert.equal(hostRedirect(parseRoute("#/dashboard/123/ai"), MAIN_HOST), "https://dash.tryace.site/#/dashboard/123/ai");
  assert.equal(hostRedirect(parseRoute("", DOCS_HOST), DOCS_HOST), null);
  assert.equal(hostRedirect(parseRoute("#/comandos", DOCS_HOST), DOCS_HOST), "https://tryace.site/#/comandos");
  assert.equal(hostRedirect(parseRoute("#/docs/marca"), "localhost"), null);
});
