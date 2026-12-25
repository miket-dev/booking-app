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

test("an error names the variable and never its value", async () => {
  vi.stubEnv("APP_URL", "");
  vi.stubEnv("SESSION_SECRET", "too-short");
  const error = await load().catch((reason: Error) => reason.message);
  expect(error).toContain("SESSION_SECRET, APP_URL");
  expect(error).not.toContain("too-short");
});
