import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const width of [320, 768, 1280]) {
  test(`home has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("main#conteudo")).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
  });
}

test("unknown docs slugs replace the URL with the canonical first document", async ({ page }) => {
  await page.goto("/#/docs/rota-inexistente");
  await expect(page).toHaveURL(/#\/docs\/inicio$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Início rápido");
});

for (const route of ["/", "/#/docs", "/#/comandos", "/#/agente", "/#/dashboard"]) {
  test(`${route} has no WCAG accessibility violations`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(route);
    await page.locator("main").waitFor();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
}
