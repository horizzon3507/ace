import { expect, test } from "@playwright/test";

test("cloud field is reused between dot passes", async ({ page }) => {
  await page.addInitScript(`
    window.__aceHalftoneDraws = [];
    const original = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      window.__aceHalftoneDraws.push({
        cell: Boolean(this.getParameter(this.FRAMEBUFFER_BINDING)),
      });
      return original.apply(this, args);
    };
  `);
  const fixedTime = Date.UTC(2026, 0, 1, 12);
  await page.clock.install({ time: fixedTime - 10_000 });
  await page.goto("/");
  await page.locator(".hero-halftone").waitFor();
  await page.clock.pauseAt(fixedTime);
  await page.clock.runFor(1_200);
  const draws = await page.evaluate(() => window.__aceHalftoneDraws);
  const cellPasses = draws.filter((draw) => draw.cell).length;
  const dotPasses = draws.filter((draw) => !draw.cell).length;

  expect(dotPasses).toBeGreaterThanOrEqual(20);
  expect(cellPasses).toBeGreaterThan(0);
  expect(cellPasses).toBeLessThanOrEqual(Math.ceil(dotPasses / 3) + 1);
});
