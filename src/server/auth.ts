import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getEnv } from "@/lib/env";
import type { Person, Registration } from "@/lib/validation";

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

/** Call only after verifyCode. A known person keeps the saved name. */
export async function findOrCreateClient(person: Person): Promise<string> {
  // skipDuplicates makes simultaneous requests for one phone safe.
  await db.user.createMany({ data: person, skipDuplicates: true });
  return (await db.user.findUniqueOrThrow({ where: { phone: person.phone }, select: { id: true } })).id;
}

/** Call only after verifyCode. An existing administrator is returned unchanged. */
export async function registerAdmin(input: Registration): Promise<string> {
  const { phone, firstName, lastName, businessName, timezone } = input;
  const calendar = { businessName, timezone, webhookSecret: randomBytes(32).toString("hex") };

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
