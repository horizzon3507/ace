import { expect, test, type Page } from "@playwright/test";

const FIXED_TIME = Date.UTC(2026, 0, 1, 12);

async function freezeTime(page: Page): Promise<void> {
  await page.clock.install({ time: FIXED_TIME });
  await page.clock.setFixedTime(FIXED_TIME);
  await page.clock.pauseAt(FIXED_TIME);
}

async function normalizeAnimationTime(page: Page): Promise<void> {
  await page.evaluate(() => {
    const originalNow = performance.now.bind(performance);
    const frozenNow = originalNow();
    const originalRaf = window.requestAnimationFrame.bind(window);
    let firstRaf: number | null = null;
    let visualElapsed = 0;
    window.requestAnimationFrame = (callback) => originalRaf((time) => {
      if (firstRaf === null) firstRaf = time;
      visualElapsed = time - firstRaf;
      callback(visualElapsed);
    });
    performance.now = () => frozenNow + visualElapsed;
  });
}

async function remountHome(page: Page): Promise<void> {
  await page.evaluate(() => { window.location.hash = "#/comandos"; });
  await expect(page.getByRole("heading", { name: "Comandos" }).first()).toBeVisible();
  await page.evaluate(() => { window.location.hash = "#/"; });
  await expect(page.locator(".hero-halftone")).toBeAttached();
}

async function forceCanvasFallback(page: Page): Promise<void> {
  await page.addInitScript(`
    (() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        if (["webgl", "webgl2", "experimental-webgl"].includes(type)) return null;
        return original.call(this, type, ...args);
      };
    })();
  `);
}

for (const theme of ["light", "dark"] as const) {
  for (const renderer of ["webgl", "2d"] as const) {
    for (const motion of ["normal", "reduced"] as const) {
      test(`halftone fixed frame: ${theme} ${renderer} ${motion}`, async ({ page }) => {
        await page.emulateMedia({
          colorScheme: theme,
          reducedMotion: motion === "reduced" ? "reduce" : "no-preference",
        });
        if (renderer === "2d") await forceCanvasFallback(page);
        await page.goto("/#/comandos");
        await expect(page.getByRole("heading", { name: "Comandos" }).first()).toBeVisible();
        await page.evaluate(() => { window.location.hash = "#/"; });
        const canvas = page.locator(".hero-halftone");
        await canvas.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await freezeTime(page);
        await normalizeAnimationTime(page);
        await remountHome(page);
        await page.clock.runFor(1_200);
        await page.addStyleTag({
          content: ".site-header, .hero-inner, .hero-scrim { visibility: hidden !important; }",
        });
        await expect(canvas).toHaveScreenshot(
          `hero-${theme}-${renderer}-${motion}.png`,
          { animations: "disabled", maxDiffPixels: 64, timeout: 30_000 },
        );
      });
    }
  }
}
