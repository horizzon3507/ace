import { expect, test } from "@playwright/test";

test("a cold dashboard does not download Home or the halftone engine", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(request.url());
  });
  await page.route("**/api/me", (route) => route.fulfill({ json: {
    configured: true, authenticated: false,
    redirectUri: "https://tryace.site/api/auth/callback",
  } }));
  await page.goto("/#/dashboard/entrar");
  await expect(page.getByRole("link", { name: "Entrar com Fluxer" })).toBeVisible();
  expect(scripts.some((url) => /\/home-page-|\/halftone-sky-/.test(url))).toBe(false);
  const logo = page.locator(".dash-bar .brand");
  const eye = logo.locator("path").first();
  const resting = await eye.getAttribute("d");
  await logo.focus();
  await expect(eye).not.toHaveAttribute("d", resting!);
  await expect(eye).toHaveAttribute("d", resting!);
  await logo.blur();
  await logo.focus();
  await expect(eye).not.toHaveAttribute("d", resting!);
});

test("the dashboard suspense skeleton keeps its structural layout", async ({ page }) => {
  const { promise: chunkGate, resolve: releaseChunk } = Promise.withResolvers<void>();
  await page.route("**/assets/dashboard-page-*.js", async (route) => {
    await chunkGate;
    await route.continue();
  });
  await page.route("**/api/me", (route) => route.fulfill({ json: {
    configured: true, authenticated: false,
    redirectUri: "https://tryace.site/api/auth/callback",
  } }));
  await page.goto("/#/dashboard/entrar", { waitUntil: "domcontentloaded" });
  try {
    const skeleton = page.locator(".sk-dashboard");
    await expect(skeleton).toBeVisible();
    const gridTemplate = (node: Element) => getComputedStyle(node).gridTemplateColumns;
    await expect.poll(() => page.locator(".sk-dash-summary").evaluate(gridTemplate)).not.toBe("none");
    await expect.poll(() => page.locator(".sk-dash-stats").evaluate(gridTemplate)).not.toBe("none");
    await expect.poll(() => page.locator(".sk-dash-row").first().evaluate((node) => getComputedStyle(node).display)).toBe("flex");
  } finally {
    releaseChunk();
  }
  await expect(page.getByRole("link", { name: "Entrar com Fluxer" })).toBeVisible();
});

for (const anchor of ["recursos", "duvidas", "demonstracao"]) {
  test(`a cold lazy Home scrolls to ${anchor}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/#/${anchor}`);
    const section = page.locator(`#${anchor}`);
    await expect(section).toBeVisible();
    await expect.poll(() => section.evaluate((node) => node.getBoundingClientRect().top))
      .toBeLessThan(100);
  });
}
