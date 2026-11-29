import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const useLocalChrome =
  !process.env.CI &&
  !process.env.PLAYWRIGHT_BROWSERS_PATH &&
  existsSync("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: "http://127.0.0.1:4321",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(useLocalChrome ? { channel: "chrome" } : {}),
      },
    },
  ],
  webServer: {
    command:
      "pnpm exec astro preview --host 127.0.0.1 --port 4321 --ignore-lock",
    url: "http://127.0.0.1:4321",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      ASTRO_TELEMETRY_DISABLED: "1",
      ASTRO_PREVIEW_BACKGROUND: "0",
    },
  },
});
