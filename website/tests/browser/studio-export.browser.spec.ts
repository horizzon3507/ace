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

async function configureSmallExport(page: Page): Promise<void> {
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
  });
}

test("Studio APNG fallback sends frames without retaining them", async ({ page }) => {
  await page.addInitScript(`
    Object.defineProperty(globalThis, "OffscreenCanvas", {
      configurable: true,
      value: undefined,
    });
  `);
  await configureSmallExport(page);
  const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
  await page.getByRole("button", { name: "APNG", exact: true }).click();
  const decoded = await decodeDownload(page, await downloadPromise, "image/apng");
  expect(decoded).toEqual({ frameCount: 6, width: 128, height: 128 });
});
