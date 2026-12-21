import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PREVIEW_RESOURCES } from "../../src/home/dashboard-model";

for (const [width, theme] of [[320, "dark"], [1280, "light"]] as const) {
  test(`Tickets: atendimento e exclusão confirmada em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((theme) => localStorage.setItem("color-scheme", theme), theme);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const roleId = "200200200200200209";
    const channelId = "100100100100100109";
    const ticket = { userId: "300300300300300301", roleId, channelId, createdAt: 1797750000000 };
    const state = { roleId: null as string | null, open: [ticket] };
    const changes: unknown[] = [];
    let fail = true;
    await page.route("**/api/me", (route) => route.fulfill({ json: {
      configured: true, authenticated: true, redirectUri: "https://tryace.site/api/auth/callback",
      user: { id: "42", username: "tester", globalName: "Tester", avatarUrl: null },
      guilds: [{ id: "1", name: "Comunidade Fluxer", botPresent: true, iconUrl: null }],
    } }));
    await page.route("**/api/guilds/1/config", (route) => route.fulfill({ json: { prefix: "a." } }));
    await page.route("**/api/guilds/1/resources", (route) => route.fulfill({ json: {
      roles: [...PREVIEW_RESOURCES.roles, { id: roleId, name: "Suporte", position: 6, managed: false, color: 0 }],
      channels: [...PREVIEW_RESOURCES.channels, { id: channelId, name: "ticket-301", type: 0, position: 8 }],
    } }));
    await page.route("**/api/guilds/1/tickets", (route) => {
      if (fail) {
        return route.fulfill({ status: 503, json: { error: "Serviço indisponível." } });
      }
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        changes.push(body);
        state.roleId = body.roleId;
      }
      return route.fulfill({ json: state });
    });
    await page.route("**/api/guilds/1/tickets/close", (route) => {
      changes.push([route.request().method(), route.request().postDataJSON()]);
      state.open = [];
      return route.fulfill({ json: state });
    });
    await page.goto("/#/dashboard/1/tickets");
    await expect(page.getByRole("alert")).toHaveText("Serviço indisponível.");
    fail = false;
    await page.getByRole("button", { name: "Tentar novamente" }).click();
    await page.getByRole("button", { name: /^Cargo de suporte:/ }).click();
    await page.getByRole("button", { name: "Suporte", exact: true }).click();
    await page.getByRole("button", { name: "Salvar cargo" }).click();
    await expect(page.getByText("Cargo de suporte salvo.")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `reports/tickets-${width}-${theme}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
    await page.getByRole("button", { name: "Desativar novos tickets" }).click();
    await expect(page.getByText("Novos tickets desativados.", { exact: true })).toBeVisible();
    const close = page.getByRole("button", { name: "Fechar ticket #ticket-301" });
    page.once("dialog", (dialog) => dialog.dismiss());
    await close.click();
    state.open = [{ ...ticket, userId: "300300300300300302" }];
    await page.getByRole("button", { name: "Atualizar lista" }).click();
    await expect(page.getByText("Autor: 300300300300300302")).toBeVisible();
    await expect(close).toBeEnabled();
    expect(changes).toEqual([{ roleId }, { roleId: null }]);
    page.once("dialog", async (dialog) => {
      expect(dialog.message()).toContain("#ticket-301 e todas as mensagens serão excluídos");
      await dialog.accept();
    });
    await close.click();
    await expect(page.getByText("Nenhum ticket aberto.")).toBeVisible();
    expect(changes).toEqual([{ roleId }, { roleId: null }, ["POST", { channelId, confirm: true }]]);
    expect(errors).toEqual([]);
  });
}
