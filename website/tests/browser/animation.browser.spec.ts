import { expect, test } from "@playwright/test";

test("chat mounts only active and leaving scenes", async ({ page }) => {
  const fixedTime = Date.UTC(2026, 0, 1, 12);
  await page.clock.install({ time: fixedTime - 10_000 });
  await page.goto("/");
  const scenes = page.locator(".chat-scene");
  await expect(scenes).toHaveCount(1);
  await expect(scenes.first()).toHaveAttribute("data-state", "active");
  await page.clock.pauseAt(fixedTime);

  await page.getByRole("tab", { name: "Moderação" }).click();
  await expect(scenes).toHaveCount(2);
  await expect(page.locator('.chat-scene[data-state="leaving"]')).toHaveCount(1);
  await page.clock.runFor(400);
  await expect(scenes).toHaveCount(1);
  await expect(page.getByRole("tab", { name: "Moderação" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await page.getByRole("tab", { name: "Moderação" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Gráficos" })).toBeFocused();
  await expect(page.getByRole("tab", { name: "Gráficos" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("reduced motion leaves no animation frame loop", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(`
    window.__aceRafRequests = 0;
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = function (callback) {
      window.__aceRafRequests += 1;
      return original.call(this, callback);
    };
  `);
  await page.goto("/");
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__aceRafRequests = 0; });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__aceRafRequests)).toBe(0);
});

test("visible characters share one frame queue and pause when hidden", async ({ page }) => {
  await page.addInitScript(`
    window.__aceRafFrameTimes = [];
    const originalRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = function (callback) {
      return originalRaf.call(this, (time) => {
        window.__aceRafFrameTimes.push(time);
        callback(time);
      });
    };
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl" || type === "2d") return null;
      return originalGetContext.call(this, type, ...args);
    };
  `);
  await page.goto("/");
  await page.locator(".chat-demo").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__aceRafFrameTimes = []; });
  await page.waitForTimeout(1_000);
  const frameTimes = await page.evaluate(() => window.__aceRafFrameTimes);
  const perFrame = new Map();
  for (const time of frameTimes) perFrame.set(time, (perFrame.get(time) ?? 0) + 1);
  expect(frameTimes.length).toBeGreaterThan(0);
  expect(Math.max(...perFrame.values())).toBe(1);

  const path = page
    .locator('.chat-scene[data-state="active"] svg.chat-avatar')
    .first()
    .locator("path")
    .first();
  let restingPath = await path.getAttribute("d");
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.waitForTimeout(150);
    const current = await path.getAttribute("d");
    if (current === restingPath) break;
    restingPath = current;
    if (attempt === 19) throw new Error("chat avatar did not reach its resting animation");
  }
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(100);
  const hiddenPath = await path.getAttribute("d");
  await page.waitForTimeout(200);
  expect(await path.getAttribute("d")).toBe(hiddenPath);

  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(200);
  expect(await path.getAttribute("d")).toBe(hiddenPath);
});

test("hero interaction wakes the resting character", async ({ page }) => {
  await page.goto("/");
  const path = page.locator(".hero-ace svg path").first();
  await page.waitForTimeout(2_000);
  const restingPath = await path.getAttribute("d");
  await page.waitForTimeout(150);
  expect(await path.getAttribute("d")).toBe(restingPath);

  const bounds = await page.locator(".hero-ace-wrap").boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
  await page.waitForTimeout(200);
  expect(await path.getAttribute("d")).not.toBe(restingPath);
});
