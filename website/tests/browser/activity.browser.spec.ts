import { expect, test } from "@playwright/test";

for (const [width, theme] of [[320, "dark"], [1280, "light"]] as const) {
  test(`Cargos por atividade em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(theme => localStorage.setItem("color-scheme", theme), theme);
    const roleId = "200200200200200209";
    const changes: unknown[] = [];
    const config = { ai: { enabled: false }, prefix: "a.", activityRoles: [] };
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
      roles: [{ id: roleId, name: "Ativo", position: 1, managed: false, color: 0 }], channels: [],
    } }));
    await page.goto("/#/dashboard/1/activity");
    await page.getByText("Adicionar regra").click();
    await page.getByRole("button", { name: /^Cargo da regra 1:/ }).click();
    await page.getByRole("button", { name: "Ativo", exact: true }).click();
    await page.keyboard.press("Escape");
    await page.getByText("Pico", { exact: true }).click();
    await expect(page.getByLabel("Mensagens em 10 minutos", { exact: true })).toHaveValue("10");
    await page.getByRole("button", { name: "Aumentar mensagens em 10 minutos" }).click();
    await expect(page.getByLabel("Mensagens em 10 minutos", { exact: true })).toHaveValue("11");
    await page.getByRole("button", { name: "Diminuir mensagens em 10 minutos" }).click();
    const plus = page.getByRole("button", { name: "Aumentar mensagens em 10 minutos" });
    const field = page.getByRole("spinbutton");
    await plus.hover();
    await page.mouse.down();
    await expect.poll(async () => Number(await field.inputValue())).toBeGreaterThan(12);
    await page.mouse.up();
    const released = await field.inputValue();
    await page.waitForTimeout(200);
    await expect(field).toHaveValue(released);
    await page.getByRole("radio", { name: "Pico" }).press("End");
    await expect(page.getByRole("radio", { name: "Ranking" })).toBeChecked();
    await page.getByLabel("Posição máxima no ranking do dia", { exact: true }).fill("3");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Salvar alterações" }).last().click();
    await expect.poll(() => changes).toEqual([{ activityRoles: [{ roleId, metric: "top", threshold: 3 }] }]);
    await page.reload();
    await expect(page.getByLabel("Posição máxima no ranking do dia", { exact: true })).toHaveValue("3");
    await page.getByRole("button", { name: "Remover regra 1" }).click();
    await page.getByRole("button", { name: "Salvar alterações" }).last().click();
    await expect.poll(() => changes[1]).toEqual({ activityRoles: [] });
    await page.goto("/#/dashboard/1/ai");
    const toggle = page.getByRole("switch", { name: "Estado do agente no servidor" });
    await expect(toggle).not.toBeChecked();
    await toggle.hover();
    await page.mouse.down();
    const box = (await toggle.boundingBox())!;
    await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
    await page.mouse.up();
    await expect(toggle).toBeChecked();
    await toggle.press("Space");
    await expect(toggle).not.toBeChecked();
  });
}
