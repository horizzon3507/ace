import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("Studio maximum APNG export", async ({ page }) => {
  test.setTimeout(600_000);
  await page.goto("/#/uitests");
  await page.getByRole("button", { name: "Horizontal 1920×1080", exact: true }).click();
  await page.getByRole("button", { name: "3×", exact: true }).click();
  await page.getByLabel("Duração (s)").fill("30");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("HeapProfiler.collectGarbage");
  const before = await cdp.send("Performance.getMetrics");
  const started = Date.now();
  const downloadPromise = page.waitForEvent("download", { timeout: 550_000 });
  await page.getByRole("button", { name: "APNG", exact: true }).click();
  const download = await downloadPromise;
  const elapsedMs = Date.now() - started;
  const path = await download.path();
  if (!path) throw new Error("Download path unavailable");
  const bytes = await readFile(path);
  await cdp.send("HeapProfiler.collectGarbage");
  const after = await cdp.send("Performance.getMetrics");
  const heap = (metrics: { metrics: { name: string; value: number }[] }) =>
    metrics.metrics.find((metric) => metric.name === "JSHeapUsedSize")?.value;
  console.log(JSON.stringify({ elapsedMs, bytes: bytes.byteLength, heapBefore: heap(before), heapAfter: heap(after) }));
  const decoded = await page.evaluate(async (base64) => {
    const binary = atob(base64);
    const data = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) data[index] = binary.charCodeAt(index);
    const decoder = new ImageDecoder({ data, type: "image/apng" });
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    if (!track) throw new Error("No image track");
    const result = await decoder.decode({ frameIndex: track.frameCount - 1 });
    const output = {
      frames: track.frameCount,
      width: result.image.displayWidth,
      height: result.image.displayHeight,
    };
    result.image.close();
    decoder.close();
    return output;
  }, bytes.toString("base64"));
  expect(decoded).toEqual({ frames: 360, width: 5760, height: 3240 });
});
