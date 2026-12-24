import { randomUUID } from "node:crypto";
import { afterAll, expect, test, vi } from "vitest";
import { db } from "@/lib/db";
import { uniquePhone } from "../phone";

afterAll(() => db.$disconnect());

function createOwner() {
  return db.user.create({
    data: {
      phone: uniquePhone(),
      firstName: "Ольга",
      lastName: "Ветрова",
      calendar: { create: { timezone: "Europe/Moscow", webhookSecret: randomUUID() } },
    },
    include: { calendar: true },
  });
}

test("a phone number belongs to one user only", async () => {
  const { phone } = await createOwner();
  await expect(
    db.user.create({ data: { phone, firstName: "Анна", lastName: "Лаврова" } }),
  ).rejects.toMatchObject({ code: "P2002" });
});

test("FOR UPDATE makes the second transaction wait and see committed data", async () => {
  const owner = await createOwner();
  const calendarId = owner.calendar!.id;
  const locked = Promise.withResolvers<number>();
  const release = Promise.withResolvers<void>();

  const first = db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Calendar" WHERE "id" = ${calendarId} FOR UPDATE`;
    const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
    locked.resolve(pid);
    await release.promise;
    await tx.booking.create({
      data: {
        calendarId,
        clientId: owner.id,
        startsAt: new Date("2030-01-01T10:00:00Z"),
        firstName: "Анна",
        lastName: "Лаврова",
      },
    });
  });
  // Without this, a failure before the lock is taken would hang the test.
  first.catch(locked.reject);
  const firstPid = await locked.promise;

  const second = db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Calendar" WHERE "id" = ${calendarId} FOR UPDATE`;
    return tx.booking.count({ where: { calendarId } });
  });

  try {
    // Ask PostgreSQL who is blocked; stay below Prisma's 5 s transaction timeout.
    await vi.waitFor(
      async () => {
        const blocked = await db.$queryRaw<unknown[]>`
          SELECT pid FROM pg_stat_activity WHERE ${firstPid}::int = ANY(pg_blocking_pids(pid))`;
        expect(blocked).toHaveLength(1);
      },
      { timeout: 3000 },
    );
  } finally {
    release.resolve();
  }

  await first;
  expect(await second).toBe(1);
});
