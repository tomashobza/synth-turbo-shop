import { defineConfig, devices } from "@playwright/test";
import { ADMIN_URL, E2E_DATABASE_URL, WEB_URL } from "./env.js";

const CI = !!process.env.CI;
const serverEnv = { DATABASE_URL: E2E_DATABASE_URL, NEXT_TELEMETRY_DISABLED: "1" };

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  // Runs after the web servers are up (they only need the DB per request).
  // Specs share one seeded database and mutate stock, so they run serially.
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "pnpm --filter @turbo-shop/web start",
      url: `${WEB_URL}/api/health`,
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "pnpm --filter @turbo-shop/admin start",
      url: `${ADMIN_URL}/api/health`,
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
