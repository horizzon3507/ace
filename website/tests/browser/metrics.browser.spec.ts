import { expect, test } from "@playwright/test";

for (const [width, theme] of [[320, "dark"], [1280, "light"]] as const) {
  test(`Métricas em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(theme => localStorage.setItem("color-scheme", theme), theme);
    const channelId = "200200200200200209";
    const changes: unknown[] = [];
    const config = { ai: { enabled: false }, prefix: "a.", metrics: { enabled: false, frequency: "off", channelId: "" } };
    await page.route("**/api/me", route => route.fulfill({ json: {
      configured: true, authenticated: true, user: { id: "42", username: "tester" },
      guilds: [{ id: "1", name: "Comunidade Fluxer", botPresent: true, iconUrl: null }],
    } }));
    await page.route("**/api/guilds/1/config", route => {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        changes.push(body);
        Object.assign(config, body);
      }
      return route.fulfill({ json: config });
    });
    await page.route("**/api/guilds/1/resources", route => route.fulfill({ json: {
      roles: [], channels: [{ id: channelId, name: "resumos", position: 1, type: 0 }],
    } }));
    await page.route("**/api/guilds/1/metrics", route => route.fulfill({ json: {
      today: 20900, days: config.metrics.enabled ? {
        20900: { messages: 18, hours: [0, 18], created: 3 },
        20890: { messages: 32, hours: [32], opened: 4 },
      } : {}, next: null, lastSent: null, failed: false,
    } }));
    await page.goto("/#/dashboard/1/metrics");
    await page.getByRole("switch", { name: "Coletar métricas" }).click();
    await page.getByText("Semanal", { exact: true }).click();
    await page.getByRole("button", { name: /^Canal da retrospectiva:/ }).click();
    await page.getByRole("button", { name: /resumos/ }).click();
    await page.getByRole("button", { name: "Salvar alterações" }).last().click();
    await expect.poll(() => changes).toEqual([{ metrics: { enabled: true, frequency: "weekly", channelId } }]);
    await page.reload();
    await expect(page.getByRole("radio", { name: "Semanal" })).toBeChecked();
    await expect(page.getByText("18 no período")).toBeVisible();
    await page.getByText("30 dias", { exact: true }).click();
    await expect(page.getByText("50 no período")).toBeVisible();
    await page.getByLabel("Indicador diário").selectOption("created");
    await expect(page.getByText("3 no período")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
