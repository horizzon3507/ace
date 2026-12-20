import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const manifest = JSON.parse(readFileSync(path.join(dist, ".vite/manifest.json"), "utf8"));
const entry = "index.html";
assert.ok(manifest[entry]?.isEntry, "The HTML app entry must exist in the Vite manifest");
const visited = new Set();
const scripts = new Set();
const styles = new Set();
function visit(key) {
  if (visited.has(key)) return;
  visited.add(key);
  const chunk = manifest[key];
  assert.ok(chunk, `Missing chunk: ${key}`);
  if (chunk.file.endsWith(".js") && !chunk.file.startsWith("assets/react-vendor-")) scripts.add(chunk.file);
  if (chunk.file.endsWith(".css")) styles.add(chunk.file);
  for (const css of chunk.css ?? []) styles.add(css);
  for (const imported of chunk.imports ?? []) visit(imported);
}
visit(entry);
const inventory = (files) => [...files].map((file) => ({
  file,
  bytes: statSync(path.join(dist, file)).size,
}));
const js = inventory(scripts);
const css = inventory(styles);
const jsBytes = js.reduce((total, item) => total + item.bytes, 0);
const cssBytes = css.reduce((total, item) => total + item.bytes, 0);
console.log(JSON.stringify({
  shared: { jsBytes, cssBytes, js, css },
  routes: Object.entries(manifest).filter(([, chunk]) => chunk.isDynamicEntry)
    .map(([source, chunk]) => ({ source, file: chunk.file, bytes: statSync(path.join(dist, chunk.file)).size, css: chunk.css ?? [] })),
}, null, 2));
assert.ok(jsBytes <= 40_000, `Shared app JS ${jsBytes} exceeds 40,000 bytes`);
assert.ok(cssBytes <= 54_600, `Shared CSS ${cssBytes} exceeds 54,600 bytes`);
