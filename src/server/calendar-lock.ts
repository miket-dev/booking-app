import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export type Busy = { ok: false; code: "busy" };

/** Runs one at a time per calendar, so bookings and schedule changes never overlap. */
export async function withCalendarLock<T>(
  calendarId: string,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
  lockTimeoutMs = 4_000,
): Promise<T | Busy> {
  try {
    return await db.$transaction(
      async (tx) => {
        // Prisma's own timeout does not stop a query that is waiting for a lock.
        await tx.$queryRaw`SELECT set_config('lock_timeout', ${String(lockTimeoutMs)}, true)`;
        await tx.$queryRaw`SELECT id FROM "Calendar" WHERE id = ${calendarId} FOR UPDATE`;
        return run(tx);
      },
      // Another level would take its snapshot before the wait and miss new bookings.
      { maxWait: 5_000, timeout: 10_000, isolationLevel: "ReadCommitted" },
    );
  } catch (error) {
    if (isTimeout(error)) return { ok: false, code: "busy" };
    throw error;
  }
}

// The transaction is rolled back in both cases, so nothing was written.
function isTimeout(error: unknown) {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  // P2028: no free connection. 55P03: PostgreSQL stopped waiting for the lock.
  return error.code === "P2028" || (error.code === "P2010" && error.message.includes("55P03"));
}
