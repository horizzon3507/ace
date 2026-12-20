import { defineConfig } from "@playwright/test";
import { browserLaunchOptions } from "./tests/browser/browser-options";

export default defineConfig({
  testDir: "./tests/browser",
  testIgnore: ["**/*.perf.spec.ts", "**/*.stress.spec.ts"],
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 1280, height: 900 },
    screenshot: "only-on-failure",
    launchOptions: browserLaunchOptions(),
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
  },
});
