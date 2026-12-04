import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";
import { testDatabaseUrl } from "./scripts/prepare-test-db";

/**
 * Full user-flow tests against the PRODUCTION build and the separate *_test database (never dev data).
 * Run `pnpm test:flows`: prepares the test DB, builds, serves on :3100, and drives the real UI.
 */
const DATABASE_URL = testDatabaseUrl();
process.env.DATABASE_URL = DATABASE_URL;

export default defineConfig({
  testDir: "tests/flows",
  fullyParallel: false, workers: 1, timeout: 120_000,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure", screenshot: "only-on-failure", timezoneId: "Asia/Kolkata", locale: "en-IN" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "rm -rf .next/standalone/.next/static && cp -R .next/static .next/standalone/.next/static && RATE_LIMIT_AUTH_PER_10MIN=100000 CRON_SECRET=flows-cron-secret-123456 PORT=3100 HOSTNAME=127.0.0.1 node -r dotenv/config .next/standalone/server.js", url: "http://localhost:3100/login", reuseExistingServer: false, timeout: 60_000, env: { DATABASE_URL, NODE_ENV: "production" } },
});
