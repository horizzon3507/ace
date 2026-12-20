import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_DOC_SLUG, parseRoute, routeHref } from "../../src/lib/router";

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
  assert.equal(parseRoute("#/unknown/path").page, "home");
});
