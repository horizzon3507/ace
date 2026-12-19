import type { LaunchOptions } from "@playwright/test";

export function browserLaunchOptions(): LaunchOptions {
  return {
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  };
}
