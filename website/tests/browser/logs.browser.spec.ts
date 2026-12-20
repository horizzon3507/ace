import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { DEFAULT_GUILDS, PREVIEW_RESOURCES } from "../../src/home/dashboard-model";

const stage = process.env.ACE_LOGS_SCREENSHOT_STAGE ?? "after";

for (const width of [320, 768, 1280, 1920]) {
  for (const theme of ["light", "dark"] as const) {
    test(`Logs is readable and usable at ${width}px in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript((theme) => localStorage.setItem("color-scheme", theme), theme);
      await page.route("**/api/me", (route) => route.fulfill({ json: {
        configured: true, authenticated: true, redirectUri: "https://tryace.site/api/auth/callback",
        user: { id: "42", username: "tester", globalName: "Tester", avatarUrl: null },
        guilds: [{ id: "1", name: "Comunidade Fluxer", botPresent: true, iconUrl: null }],
      } }));
      await page.route("**/api/guilds/1/config", (route) => route.fulfill({
        json: { prefix: "a.", logs: DEFAULT_GUILDS[0]!.logs },
      }));
      await page.route("**/api/guilds/1/resources", (route) => route.fulfill({ json: PREVIEW_RESOURCES }));
      await page.route("**/api/guilds/1/logs/test", (route) => route.fulfill({
        json: { channelId: DEFAULT_GUILDS[0]!.logs.channelId },
      }));
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto("/#/dashboard/1/logs");
      await expect(page.getByText("Logs do servidor", { exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `reports/logs-${stage}-${width}-${theme}.png`, fullPage: true });
      const metrics = await page.locator('[data-section="logs"]').evaluate((section) => {
        const hint = section.querySelector(".dash-hint")!;
        const control = section.querySelector(".resource-trigger")!;
        return {
          hintFont: parseFloat(getComputedStyle(hint).fontSize),
          controlHeight: control.getBoundingClientRect().height,
          contentWidth: section.getBoundingClientRect().width,
          viewport: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
        };
      });
      console.log(JSON.stringify({ width, theme, stage, ...metrics }));
      if (stage === "before") return;
      expect(metrics.hintFont).toBeGreaterThanOrEqual(14);
      expect(metrics.controlHeight).toBeGreaterThanOrEqual(44);
      expect(metrics.scrollWidth).toBeLessThanOrEqual(width + 1);
      if (width === 1280) expect(metrics.contentWidth).toBeGreaterThanOrEqual(850);
      if (width === 1920) expect(metrics.contentWidth).toBeGreaterThanOrEqual(1500);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations).toEqual([]);
      const trigger = page.getByRole("button", { name: /^Canal padrão de logs/ });
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog", { name: "Canal padrão de logs", exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.getByRole("button", { name: /Canais dedicados por categoria/ }).click();
      await expect(page.getByRole("button", { name: /^Canais para Mensagens/ })).toBeVisible();
      await page.getByRole("switch", { name: "Ignorar mensagens de bots nos logs" }).click();
      await expect(page.getByRole("switch", { name: "Ignorar mensagens de bots nos logs" })).not.toBeChecked();
      await page.getByRole("button", { name: "Enviar teste" }).click();
      await expect(page.getByText("Embed de teste enviado em #logs.", { exact: true }).first()).toBeVisible();
      expect(errors).toEqual([]);
    });
  }
}
