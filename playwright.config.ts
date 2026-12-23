import { defineConfig, devices } from "@playwright/test";

// Its own port, build folder and database: see scripts/e2e-server.mjs.
const port = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  timeout: 60_000,
  fullyParallel: false,
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { ...devices["iPhone 13"], browserName: "chromium", viewport: { width: 375, height: 812 } } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
  ],
  webServer: process.env.E2E_NO_SERVER
    ? undefined
    : { command: "node scripts/e2e-server.mjs", url: `http://localhost:${port}`, reuseExistingServer: !process.env.CI, timeout: 180_000 },
});
