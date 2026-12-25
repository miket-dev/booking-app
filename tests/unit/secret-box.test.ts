import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

/** The key is remembered, so another key needs the modules loaded again. */
const load = () => import("@/server/secret-box");

test("a secret comes back, and equal secrets look different", async () => {
  const { encrypt, decrypt } = await load();
  const [first, second] = [encrypt("секрет"), encrypt("секрет")];
  expect(first).not.toBe(second);
  expect([decrypt(first), decrypt(second)]).toEqual(["секрет", "секрет"]);
});

test("a changed or foreign value is refused", async () => {
  const { encrypt, decrypt } = await load();
  const stored = encrypt("secret");
  const bytes = Buffer.from(stored, "base64");
  // One bit in the nonce, in the tag and in the data.
  for (const index of [0, 12, bytes.length - 1]) {
    const changed = Buffer.from(bytes);
    changed[index] ^= 1;
    expect(decrypt(changed.toString("base64"))).toBeNull();
  }
  for (const value of ["", "secret", randomBytes(32).toString("hex")]) {
    expect(decrypt(value)).toBeNull();
  }
  vi.resetModules();
  vi.stubEnv("WEBHOOK_SECRET_KEY", randomBytes(32).toString("base64"));
  expect((await load()).decrypt(stored)).toBeNull();
});
