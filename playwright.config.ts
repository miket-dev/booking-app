import "dotenv/config";
import { defineConfig } from "@playwright/test";
import { getE2eDatabaseUrl } from "./tests/test-database";

const PORT = 3210;
const origin = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/setup.ts",
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  reporter: "list",
  use: {
    baseURL: origin,
    locale: "ru-RU",
    timezoneId: "Europe/Moscow",
    trace: "retain-on-failure",
    // For example "chrome" or "msedge" to use an installed browser.
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
  },
  webServer: {
    // Without npm in between, so that stopping it stops the server itself.
    command: `node node_modules/next/dist/bin/next start -p ${PORT}`,
    url: origin,
    env: {
      DATABASE_URL: getE2eDatabaseUrl(),
      SESSION_SECRET: "e2e-session-secret-with-32-characters",
      OTP_TEST_CODE: "0000",
      WEBHOOK_SECRET_KEY: "dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktMTIzNDU=",
      APP_URL: origin,
    },
  },
});
