import { expect, test, type Page } from "@playwright/test";

const FIXED_TIME = Date.UTC(2026, 0, 1, 12);

async function freezeTime(page: Page): Promise<void> {
  await page.clock.install({ time: FIXED_TIME });
  await page.clock.pauseAt(FIXED_TIME);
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
        await freezeTime(page);
        if (renderer === "2d") await forceCanvasFallback(page);
        await page.goto("/");
        const canvas = page.locator(".hero-halftone");
        await canvas.waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.clock.runFor(1_200);
        await expect(canvas).toHaveScreenshot(
          `hero-${theme}-${renderer}-${motion}.png`,
          { animations: "disabled", timeout: 30_000 },
        );
      });
    }
  }
}
