import { afterEach, beforeEach, expect, test, vi } from "vitest";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

/** The module remembers the first result, so each test loads it again. */
const load = async () => (await import("@/lib/env")).getEnv();

test("the address of the site comes from APP_URL, then from Vercel", async () => {
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "zapishis.vercel.app");
  vi.stubEnv("APP_URL", "https://book.example/path");
  expect((await load()).APP_URL).toBe("https://book.example");
  vi.resetModules();
  vi.stubEnv("APP_URL", "");
  expect((await load()).APP_URL).toBe("https://zapishis.vercel.app");
  vi.resetModules();
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_BRANCH_URL", "zapishis-git-new.vercel.app");
  expect((await load()).APP_URL).toBe("https://zapishis-git-new.vercel.app");
});

test("a key that fails several checks is named once", async () => {
  vi.stubEnv("WEBHOOK_SECRET_KEY", "abc");
  const error = await load().catch((reason: Error) => reason.message);
  expect(error).toBe("Missing or invalid environment variables: WEBHOOK_SECRET_KEY");
});

test("an error names the variable and never its value", async () => {
  vi.stubEnv("APP_URL", "");
  vi.stubEnv("SESSION_SECRET", "too-short");
  // Valid base64, but only 16 bytes.
  vi.stubEnv("WEBHOOK_SECRET_KEY", "c2l4dGVlbi1ieXRlcy1rZQ==");
  const error = await load().catch((reason: Error) => reason.message);
  expect(error).toContain("SESSION_SECRET, WEBHOOK_SECRET_KEY, APP_URL");
  expect(error).not.toContain("too-short");
  expect(error).not.toContain("c2l4");
});
