import { defineConfig } from "@playwright/test";

const clientURL = process.env.E2E_CLIENT_URL ?? "http://localhost:1234";
const adminURL = process.env.E2E_ADMIN_URL ?? "http://localhost:1235";

// The Compose stack is started outside Playwright (scripts/frontend-e2e-env.sh up).
export default defineConfig({
  testDir: "e2e",
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    locale: "en-US",
    actionTimeout: 15_000,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    browserName: "chromium",
  },
  projects: [
    {
      name: "client",
      testMatch: "client-login.spec.ts",
      use: { baseURL: clientURL },
    },
    {
      name: "admin",
      testMatch: "admin-login.spec.ts",
      use: { baseURL: adminURL },
    },
  ],
});
