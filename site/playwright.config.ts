import { defineConfig, devices } from "@playwright/test";

// Runs against a production build reading the fixture database (`pnpm db:fixtures`).
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  // CI's runner has 4 cores, of which Playwright would take half; the suite already passes on
  // more workers locally, against the same single server and database.
  workers: process.env.CI ? 4 : undefined,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm start --port 3100",
    url: "http://localhost:3100",
    // Never test a server left running from an older build.
    reuseExistingServer: false,
  },
});
