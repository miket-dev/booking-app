import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import type { Person, Registration } from "@/lib/validation";
import { createWebhookSecret } from "./webhook";

/** The single place to replace with a real SMS check. */
export async function verifyCode(phone: string, code: string) {
  return code === getEnv().OTP_TEST_CODE;
}

export function findUserByPhone(phone: string) {
  return db.user.findUnique({
    where: { phone },
    select: { id: true, calendar: { select: { id: true } } },
  });
}

/** Call only after verifyCode. The name typed last becomes the name in the profile. */
export async function saveClient({ phone, firstName, lastName }: Person): Promise<string> {
  const name = { firstName, lastName };
  const user = await db.user.upsert({
    where: { phone },
    create: { phone, ...name },
    update: name,
    select: { id: true },
  });
  return user.id;
}

/** Call only after verifyCode. An existing administrator is returned unchanged. */
export async function registerAdmin(input: Registration): Promise<string> {
  const { phone, firstName, lastName, businessName, timezone } = input;
  const calendar = { businessName, timezone, webhookSecret: createWebhookSecret() };

  const existing = await findUserByPhone(phone);
  if (existing?.calendar) return existing.id;

  try {
    if (existing) {
      await db.$transaction([
        db.calendar.create({ data: { ...calendar, ownerId: existing.id } }),
        db.user.update({ where: { id: existing.id }, data: { firstName, lastName } }),
      ]);
      return existing.id;
    }
    const user = await db.user.create({
      data: { phone, firstName, lastName, calendar: { create: calendar } },
      select: { id: true },
    });
    return user.id;
  } catch (error) {
    // Lost a race against a simultaneous request for the same phone: start over.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return registerAdmin(input);
    }
    throw error;
  }
}
