import { expect, test } from "@playwright/test";

test("Studio unmount revokes download URLs before their timers fire", async ({ page }) => {
  await page.addInitScript(`
    globalThis.__downloadUrls = new Set();
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      globalThis.__downloadUrls.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      globalThis.__downloadUrls.delete(url);
      revoke(url);
    };
  `);
  await page.goto("/#/uitests");
  await page.getByRole("button", { name: "Emoji 128×128", exact: true }).click();
  await page.getByLabel("Duração (s)").fill("0.5");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "APNG", exact: true }).click();
  await download;
  await page.evaluate(() => { location.hash = "#/docs/inicio"; });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Início rápido");
  expect(await page.evaluate("globalThis.__downloadUrls.size")).toBe(0);
});

test("Studio recorder constructor failures stop captured tracks", async ({ page }) => {
  await page.addInitScript(`
    globalThis.__tracks = new Set();
    const capture = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      const stream = capture.apply(this, args);
      for (const track of stream.getTracks()) {
        globalThis.__tracks.add(track);
        const stop = track.stop.bind(track);
        track.stop = () => { globalThis.__tracks.delete(track); stop(); };
      }
      return stream;
    };
    const NativeRecorder = MediaRecorder;
    globalThis.MediaRecorder = class extends NativeRecorder {
      constructor() { throw new Error("Recorder setup failed"); }
    };
  `);
  await page.goto("/#/uitests");
  await page.getByRole("button", { name: "Vídeo", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Recorder setup failed" })).toBeVisible();
  expect(await page.evaluate("globalThis.__tracks.size")).toBe(0);
});
