import { SignJWT, UnsecuredJWT } from "jose";
import { expect, test } from "vitest";
import { readSession, signSession } from "@/server/session";

const encode = (secret: string) => new TextEncoder().encode(secret);
const secret = encode(process.env.SESSION_SECRET!);

const createToken = () => new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject("user-1");

test("reads back a signed session", async () => {
  expect(await readSession(await signSession("user-1"))).toBe("user-1");
});

test("rejects a changed user id", async () => {
  const [header, , signature] = (await signSession("user-1")).split(".");
  const payload = Buffer.from(JSON.stringify({ sub: "user-2", exp: 9999999999 })).toString("base64url");
  expect(await readSession(`${header}.${payload}.${signature}`)).toBeNull();
});

test("rejects another secret, an expired, an endless and an unsigned token", async () => {
  const other = encode("another-session-secret-of-32-characters");
  expect(await readSession(await createToken().setExpirationTime("1h").sign(other))).toBeNull();
  expect(await readSession(await createToken().setExpirationTime("-1s").sign(secret))).toBeNull();
  expect(await readSession(await createToken().sign(secret))).toBeNull();
  const unsigned = new UnsecuredJWT().setSubject("user-1").setExpirationTime("1h").encode();
  expect(await readSession(unsigned)).toBeNull();
});

test("rejects garbage", async () => {
  expect(await readSession("")).toBeNull();
  expect(await readSession("not-a-token")).toBeNull();
});
