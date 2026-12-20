import { expect, test, type Page } from "@playwright/test";

const guilds = [
  { id: "1", name: "Primeiro servidor", iconUrl: null, botPresent: true },
  { id: "2", name: "Segundo servidor", iconUrl: null, botPresent: true },
];

async function mockAuth(page: Page, authenticated = true): Promise<void> {
  await page.route("**/api/me", (route) => route.fulfill({
    json: {
      configured: true,
      authenticated,
      redirectUri: "https://tryace.site/api/auth/callback",
      bot: { id: "1565400101596172288", username: "Ace" },
      user: authenticated ? {
        id: "42", username: "tester", globalName: "Tester", avatarUrl: null,
      } : null,
      guilds: authenticated ? guilds : [],
    },
  }));
}

async function mockResources(page: Page): Promise<void> {
  await page.route("**/api/guilds/*/resources", (route) => route.fulfill({
    json: { channels: [], roles: [] },
  }));
}

test("dashboard aborts obsolete guild requests and keeps the newest response", async ({ page }) => {
  await page.addInitScript(`
    globalThis.__abortedRequests = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input, init) => {
      const url = String(input);
      init?.signal?.addEventListener("abort", () => globalThis.__abortedRequests.push(url));
      return originalFetch(input, init);
    };
  `);
  await mockAuth(page);
  await mockResources(page);
  await page.route("**/api/guilds/*/config", async (route) => {
    const first = route.request().url().includes("/guilds/1/");
    if (first) await new Promise((resolve) => setTimeout(resolve, 800));
    await route.fulfill({ json: { prefix: first ? "old" : "new" } }).catch(() => {});
  });
  const requested = page.waitForRequest("**/api/guilds/1/config");
  await page.goto("/#/dashboard/1/general");
  await requested;
  await page.evaluate(() => { location.hash = "#/dashboard/2/general"; });
  await expect(page.getByRole("heading", { name: "Prefixo", exact: true })).toBeVisible();
  await expect(page.getByLabel("Prefixo dos comandos")).toHaveValue("new");
  await page.waitForTimeout(900);
  await expect(page.getByLabel("Prefixo dos comandos")).toHaveValue("new");
  const aborted = await page.evaluate("globalThis.__abortedRequests");
  expect(aborted).toEqual(expect.arrayContaining([
    "/api/guilds/1/config",
    "/api/guilds/1/resources",
  ]));
});

test("dashboard clears stale AI runtime when a save response omits it", async ({ page }) => {
  await mockAuth(page);
  await mockResources(page);
  const runtime = {
    enabled: true,
    accountsCount: 2,
    models: { ultraFast: "u", fast: "f", agent: "a", deep: "d", fallback: "f", classifier: "c" },
  };
  await page.route("**/api/guilds/1/config", async (route) => {
    if (route.request().method() === "PUT") {
      await route.fulfill({ json: { prefix: "a.", ai: { enabled: false } } });
      return;
    }
    await route.fulfill({ json: { prefix: "a.", ai: { enabled: true }, aiRuntime: runtime } });
  });
  await page.goto("/#/dashboard/1/ai");
  await expect(page.getByText("IA online", { exact: true })).toBeVisible();
  await page.getByRole("switch", { name: "Estado do agente no servidor" }).click();
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(page.getByText("IA online", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Alterações salvas no bot." })).toBeVisible();
});

test("OAuth login keeps the API route and documents the exact external callback", async ({ page }) => {
  await mockAuth(page, false);
  await page.goto("/#/dashboard/entrar?auth_error=redirect_uri");
  await expect(page.getByRole("link", { name: "Entrar com Fluxer" })).toHaveAttribute("href", "/api/auth/login");
  await expect(page.getByText("https://tryace.site/api/auth/callback", { exact: true })).toBeVisible();
  await expect(page.getByText(/registre exatamente/)).toBeVisible();
});
