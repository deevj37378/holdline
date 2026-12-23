import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3000);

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
    : {
        // Fixed conditions: real provider keys from .env.local are blanked, so tests never call outside services.
        command: `CLOUDFLARE_API_TOKEN= CLOUDFLARE_ACCOUNT_ID= SAFE_BROWSING_KEY= SAFE_BROWSING_API_KEY= GROQ_API_KEY= ANTHROPIC_API_KEY= GEMINI_API_KEY= VAPID_PRIVATE_KEY= npx next dev -p ${port}`,
        url: `http://localhost:${port}`,
        reuseExistingServer: false,
        timeout: 120_000,
      },
});
