import { readFile } from "node:fs/promises";
import { expect, test, type Download, type Page } from "@playwright/test";

async function decodeDownload(page: Page, download: Download, mime: string) {
  const path = await download.path();
  if (!path) throw new Error("Download path unavailable");
  const bytes = await readFile(path);
  return page.evaluate(async ({ data, type }) => {
    if (typeof ImageDecoder === "undefined") throw new Error("ImageDecoder unavailable");
    const decoder = new ImageDecoder({
      data: new Uint8Array(data),
      type,
    });
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    if (!track) throw new Error("No decoded image track");
    const frameCount = track.frameCount;
    const result = await decoder.decode({ frameIndex: frameCount - 1 });
    const dimensions = {
      width: result.image.displayWidth,
      height: result.image.displayHeight,
    };
    result.image.close();
    decoder.close();
    return { frameCount, ...dimensions };
  }, { data: [...bytes], type: mime });
}

async function trackWorkers(page: Page): Promise<void> {
  await page.addInitScript(`
    globalThis.__aceWorkers = new Set();
    const NativeWorker = globalThis.Worker;
    globalThis.Worker = class extends NativeWorker {
      constructor(url, options) {
        super(url, options);
        globalThis.__aceWorkers.add(this);
      }
      terminate() {
        globalThis.__aceWorkers.delete(this);
        super.terminate();
      }
    };
  `);
}

async function activeWorkers(page: Page): Promise<number> {
  return page.evaluate("globalThis.__aceWorkers.size");
}

async function forceWorkerFallback(page: Page): Promise<void> {
  await page.route(/studio-export\.worker-.*\.js$/, async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({
      response,
      body: `globalThis.OffscreenCanvas = undefined;\n${source}`,
    });
  });
}

async function configureSmallExport(page: Page): Promise<void> {
  await trackWorkers(page);
  await page.goto("/#/uitests");
  await page.getByRole("button", { name: "Emoji 128×128", exact: true }).click();
  await page.getByLabel("Duração (s)").fill("0.5");
}

for (const kind of ["gif", "apng"] as const) {
  test(`Studio exports a native-decodable ${kind.toUpperCase()} through its worker`, async ({ page }) => {
    await configureSmallExport(page);
    const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
    await page.getByRole("button", { name: kind.toUpperCase(), exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${kind}$`));
    const decoded = await decodeDownload(page, download, `image/${kind}`);
    expect(decoded).toEqual({ frameCount: 6, width: 128, height: 128 });
    expect(await activeWorkers(page)).toBe(0);
  });
}

test("Studio APNG fallback sends frames without retaining them", async ({ page }) => {
  await forceWorkerFallback(page);
  await configureSmallExport(page);
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByRole("button", { name: "APNG", exact: true }).click();
  const decoded = await decodeDownload(page, await downloadPromise, "image/apng");
  expect(decoded).toEqual({ frameCount: 6, width: 128, height: 128 });
  expect(await activeWorkers(page)).toBe(0);
});

test("Studio cancellation terminates the active worker without a download", async ({ page }) => {
  await trackWorkers(page);
  await page.goto("/#/uitests");
  await page.getByRole("button", { name: "Horizontal 1920×1080", exact: true }).click();
  await page.getByLabel("Duração (s)").fill("30");
  let downloaded = false;
  page.on("download", () => { downloaded = true; });
  await page.getByRole("button", { name: "APNG", exact: true }).click();
  await expect.poll(() => page.locator("progress").evaluate((element) => element.value)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Cancelar exportação" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Exportação cancelada." })).toBeVisible();
  await expect(page.getByRole("button", { name: "APNG", exact: true })).toBeEnabled();
  expect(await activeWorkers(page)).toBe(0);
  expect(downloaded).toBe(false);
});

test("Studio unmount aborts its active worker", async ({ page }) => {
  await trackWorkers(page);
  await page.goto("/#/uitests");
  await page.getByRole("button", { name: "Horizontal 1920×1080", exact: true }).click();
  await page.getByLabel("Duração (s)").fill("30");
  await page.getByRole("button", { name: "APNG", exact: true }).click();
  await expect.poll(() => page.locator("progress").evaluate((element) => element.value)).toBeGreaterThan(0);
  await page.evaluate(() => { location.hash = "#/docs"; });
  await expect(page).toHaveURL(/#\/docs$/);
  expect(await activeWorkers(page)).toBe(0);
});

test("Studio worker setup failure releases its worker", async ({ page }) => {
  await forceWorkerFallback(page);
  await configureSmallExport(page);
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.getByRole("button", { name: "APNG", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Falha ao exportar: Canvas indisponível." })).toBeVisible();
  expect(await activeWorkers(page)).toBe(0);
});

test("Studio video export writes a container and stops every captured track", async ({ page }) => {
  await page.addInitScript(`
    const supports = MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported = (type) => type.startsWith("video/mp4") ? false : supports(type);
    globalThis.__aceTracks = new Set();
    const capture = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      const stream = capture.apply(this, args);
      for (const track of stream.getTracks()) {
        globalThis.__aceTracks.add(track);
        const stop = track.stop.bind(track);
        track.stop = () => { globalThis.__aceTracks.delete(track); stop(); };
      }
      return stream;
    };
  `);
  await configureSmallExport(page);
  const downloadPromise = page.waitForEvent("download", { timeout: 15_000 });
  await page.getByRole("button", { name: "Vídeo", exact: true }).click();
  const download = await downloadPromise;
  const path = await download.path();
  if (!path) throw new Error("Download path unavailable");
  const bytes = await readFile(path);
  expect(download.suggestedFilename()).toMatch(/\.webm$/);
  expect([...bytes.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
  expect(bytes.byteLength).toBeGreaterThan(1000);
  expect(await page.evaluate("globalThis.__aceTracks.size")).toBe(0);
});

test("Studio video cancellation stops capture tracks without a download", async ({ page }) => {
  await page.addInitScript(`
    globalThis.__aceTracks = new Set();
    const capture = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      const stream = capture.apply(this, args);
      for (const track of stream.getTracks()) {
        globalThis.__aceTracks.add(track);
        const stop = track.stop.bind(track);
        track.stop = () => { globalThis.__aceTracks.delete(track); stop(); };
      }
      return stream;
    };
  `);
  await page.goto("/#/uitests");
  await page.getByLabel("Duração (s)").fill("30");
  let downloaded = false;
  page.on("download", () => { downloaded = true; });
  await page.getByRole("button", { name: "Vídeo", exact: true }).click();
  await expect.poll(() => page.locator("progress").evaluate((element) => element.value)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Cancelar exportação" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Exportação cancelada." })).toBeVisible();
  expect(await page.evaluate("globalThis.__aceTracks.size")).toBe(0);
  expect(downloaded).toBe(false);
});

test("Studio recorder errors stop tracks and re-enable exports", async ({ page }) => {
  await page.addInitScript(`
    globalThis.__aceTracks = new Set();
    const capture = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function (...args) {
      const stream = capture.apply(this, args);
      for (const track of stream.getTracks()) {
        globalThis.__aceTracks.add(track);
        const stop = track.stop.bind(track);
        track.stop = () => { globalThis.__aceTracks.delete(track); stop(); };
      }
      return stream;
    };
    const NativeRecorder = globalThis.MediaRecorder;
    globalThis.MediaRecorder = class extends NativeRecorder {
      constructor(...args) {
        super(...args);
        globalThis.__aceRecorder = this;
      }
    };
  `);
  await page.goto("/#/uitests");
  await page.getByLabel("Duração (s)").fill("30");
  let downloaded = false;
  page.on("download", () => { downloaded = true; });
  await page.getByRole("button", { name: "Vídeo", exact: true }).click();
  await expect.poll(() => page.locator("progress").evaluate((element) => element.value)).toBeGreaterThan(0);
  await page.evaluate(() => { globalThis.__aceRecorder.dispatchEvent(new Event("error")); });
  await expect(page.getByRole("status").filter({ hasText: "Falha ao exportar: Falha durante a gravação do vídeo." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Vídeo", exact: true })).toBeEnabled();
  expect(await page.evaluate("globalThis.__aceTracks.size")).toBe(0);
  expect(downloaded).toBe(false);
});
