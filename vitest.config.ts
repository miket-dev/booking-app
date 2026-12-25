import "dotenv/config";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { getTestDatabaseUrl } from "./tests/test-database.ts";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/{unit,integration}/**/*.test.ts"],
    globalSetup: "./tests/global-setup.ts",
    env: {
      DATABASE_URL: getTestDatabaseUrl(),
      SESSION_SECRET: "test-session-secret-with-32-characters",
      OTP_TEST_CODE: "0000",
      WEBHOOK_SECRET_KEY: "dGVzdC1rZXktdGVzdC1rZXktdGVzdC1rZXktMTIzNDU=",
      APP_URL: "https://zapishis.example",
    },
  },
});
