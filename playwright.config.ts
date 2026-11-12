import { defineConfig, devices } from "@playwright/test";
import { e2eEnv } from "./e2e/env.ts";

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // The shared server admits two simultaneous password checks. Keep ordinary
  // browser flows below that cap; node:test covers overload rejection.
  workers: 2,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: e2eEnv.origin,
    locale: "fi-FI",
    timezoneId: "Europe/Helsinki",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node --run e2e-server",
    cwd: e2eEnv.projectRoot,
    url: new URL("/login", e2eEnv.origin).href,
    reuseExistingServer: !isCI,
  },
});
