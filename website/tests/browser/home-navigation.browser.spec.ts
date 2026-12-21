import { expect, test } from "@playwright/test";

for (const width of [390, 1440]) {
  test(`home navigation stays integrated until the hero leaves the viewport at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 });
    await page.goto("/#/");
    const hero = page.locator(".hero");
    const header = page.locator(".site-header");
    await expect(hero).toBeVisible();
    await expect(header).toBeInViewport();
    await expect(header).toHaveCSS("box-shadow", "none");
    const bounds = await hero.evaluate(node => node.getBoundingClientRect().toJSON());
    expect(bounds.top).toBe(width === 390 ? 9 : 17);
    expect(bounds.left).toBe(bounds.top);
    expect(width - bounds.right).toBe(bounds.top);
    expect(bounds.bottom).toBeGreaterThanOrEqual(page.viewportSize()!.height);
    await expect(page.locator(".rails")).not.toBeInViewport();
    await page.evaluate(() => document.fonts.ready);
    for (const remaining of [200, 1, 0, -10, 1, 200]) {
      await hero.evaluate((node, pixels) => {
        window.scrollBy({ top: node.getBoundingClientRect().bottom - pixels, behavior: "instant" });
      }, remaining);
      await expect(header).toHaveAttribute("data-scrolled", String(remaining <= 0), { timeout: 2000 });
      if (remaining > 0) {
        await expect(header).not.toBeInViewport();
      } else {
        await expect(header).toHaveCSS("animation-name", "home-nav-drop");
        await expect.poll(() => header.evaluate(node => node.getBoundingClientRect().top)).toBe(0);
      }
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(header).toBeInViewport();
  });
}

test("landing reveals new content once per document, including after navigation", async ({ page }) => {
  await page.goto("/#/");
  const first = page.locator(".feature-cell").first();
  const jump = () => first.evaluate(node => node.scrollIntoView({ behavior: "instant", block: "center" }));
  await expect(first).toHaveAttribute("data-reveal", "pending");
  await jump();
  await expect(first).toHaveAttribute("data-reveal", "shown");
  await expect(page.locator(".chat-reveal")).toHaveAttribute("data-reveal", "seen");
  const title = first.locator("h3");
  await expect(title).toHaveCSS("filter", /blur/);
  await expect(title).toHaveCSS("filter", "none");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await jump();
  await expect(title).toHaveCSS("filter", "none");
  await page.goto("/#/comandos");
  await expect(first).toHaveCount(0);
  await page.goto("/#/");
  await expect(first).toHaveAttribute("data-reveal", "seen");
  await expect(page.locator(".cta-band")).toHaveAttribute("data-reveal", "pending");
  await page.reload();
  await expect(first).toHaveAttribute("data-reveal", "pending");
});
