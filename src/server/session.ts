import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { jwtVerify, SignJWT } from "jose";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";

const COOKIE_NAME = "session";
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const getKey = () => new TextEncoder().encode(getEnv().SESSION_SECRET);

export function signSession(userId: string) {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(getKey());
}

/** Returns the user id, or null when the token is forged, expired or malformed. */
export async function readSession(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      algorithms: ["HS256"],
      requiredClaims: ["sub", "exp"],
    });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export async function createSession(userId: string) {
  (await cookies()).set(COOKIE_NAME, await signSession(userId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function deleteSession() {
  (await cookies()).delete(COOKIE_NAME);
}

// The webhook secret is left out on purpose: this object reaches many pages.
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  const id = token && (await readSession(token));
  if (!id) return null;
  return db.user.findUnique({
    where: { id },
    select: {
      id: true,
      phone: true,
      firstName: true,
      lastName: true,
      calendar: { select: { id: true, businessName: true, slug: true, timezone: true } },
    },
  });
});

// Call these in every private page and action: a layout does not protect either.
export async function requireUser() {
  return (await getCurrentUser()) ?? redirect("/login");
}

export async function requireAdmin() {
  const { calendar, ...user } = await requireUser();
  return calendar ? { ...user, calendar } : redirect("/me");
}
