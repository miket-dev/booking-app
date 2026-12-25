import { afterAll, describe, expect, test, vi } from "vitest";
import { db } from "@/lib/db";
import { saveClient } from "@/server/auth";
import { cancelByClient, cancelByOwner, createBooking } from "@/server/booking";
import { saveSchedule } from "@/server/schedule";
import {
  addBookings,
  createCalendar,
  createClient,
  createSchedule,
  daysLater,
  everyDay,
  futureSlot,
} from "../factories";
import { uniquePhone } from "../phone";

afterAll(() => db.$disconnect());

const slot = futureSlot(12);
const names = { firstName: "Мария", lastName: "Котова" };

const book = async (calendarId: string, startsAt = slot.startsAt, clientId?: string) =>
  createBooking({
    ...names,
    calendarId,
    startsAt,
    clientId: clientId ?? (await createClient()).id,
  });

const countActive = (calendarId: string, startsAt = slot.startsAt) =>
  db.booking.count({ where: { calendarId, startsAt, status: "ACTIVE" } });

const codesOf = (results: Awaited<ReturnType<typeof createBooking>>[]) =>
  results.map((result) => (result.ok ? "ok" : result.code)).sort();

/** How many connections wait for a lock held by this one. */
async function countWaiting(pid: number) {
  const [{ count }] = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))`;
  return count;
}

describe("simultaneous requests", () => {
  test.each([
    ["a group of 5", 5],
    ["an individual slot", 1],
  ])("20 clients never overfill %s", async (_name, capacity) => {
    const { id } = await createCalendar(createSchedule({ capacity }));
    const clients = await Promise.all(Array.from({ length: 20 }, createClient));
    const results = await Promise.all(clients.map((client) => book(id, slot.startsAt, client.id)));
    const expected = [...Array(20 - capacity).fill("full"), ...Array(capacity).fill("ok")];
    expect(codesOf(results)).toEqual(expected);
    expect(await countActive(id)).toBe(capacity);
  });

  test("one client gets one booking", async () => {
    const { id } = await createCalendar(createSchedule());
    const client = await createClient();
    const results = await Promise.all(
      Array.from({ length: 5 }, () => book(id, slot.startsAt, client.id)),
    );
    expect(codesOf(results)).toEqual([...Array(4).fill("duplicate"), "ok"]);
    expect(await countActive(id)).toBe(1);
  });

  test("a booking waits for a schedule being saved and follows it", async () => {
    const { id } = await createCalendar(createSchedule());
    let booking: ReturnType<typeof book> | undefined;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Calendar" WHERE id = ${id} FOR UPDATE`;
      const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      booking = book(id);
      await expect
        .poll(() => countWaiting(pid), { timeout: 5_000 })
        .toBe(1);
      await tx.workingDay.deleteMany({ where: { calendarId: id } });
    });
    expect(await booking).toEqual({ ok: false, code: "unavailable" });
  });

  test("a slot that starts during the wait is refused", async () => {
    const { id } = await createCalendar(createSchedule());
    let booking: ReturnType<typeof book> | undefined;
    try {
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Calendar" WHERE id = ${id} FOR UPDATE`;
        const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
        booking = book(id);
        await expect.poll(() => countWaiting(pid), { timeout: 5_000 }).toBe(1);
        vi.useFakeTimers({ toFake: ["Date"], now: slot.startsAt });
      });
      expect(await booking).toEqual({ ok: false, code: "unavailable" });
    } finally {
      vi.useRealTimers();
    }
  });

  test("the client and the owner cannot both cancel", async () => {
    const { id } = await createCalendar(createSchedule({ capacity: 50 }));
    const bookings = await addBookings(id, slot.startsAt, 15);
    for (const booking of bookings) {
      const [client, owner] = await Promise.all([
        cancelByClient(booking.id, booking.clientId),
        cancelByOwner(booking.id, id),
      ]);
      expect(client).not.toBe(owner);
      const { cancelledBy } = await db.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(cancelledBy).toBe(client ? "CLIENT" : "OWNER");
    }
  });
});

test("each slot of a day has its own limit", async () => {
  const own = { weekday: slot.weekday, startMinute: slot.startMinute, capacity: 1 };
  const { id } = await createCalendar(createSchedule({ capacity: 2, slotCapacities: [own] }));
  const other = futureSlot(13).startsAt;
  const client = await createClient();
  expect((await book(id, slot.startsAt, client.id)).ok).toBe(true);
  // "You are already booked" helps this client more than "no places".
  expect(await book(id, slot.startsAt, client.id)).toEqual({ ok: false, code: "duplicate" });
  expect(await book(id)).toEqual({ ok: false, code: "full" });
  expect((await book(id, other)).ok).toBe(true);
  expect((await book(id, other)).ok).toBe(true);
  expect(await book(id, other)).toEqual({ ok: false, code: "full" });
});

test("an overfilled slot stays closed until there is a free place", async () => {
  const calendar = await createCalendar(createSchedule());
  const bookings = await addBookings(calendar.id, slot.startsAt, 3);
  await saveSchedule(calendar.id, createSchedule({ capacity: 2 }), true);
  await cancelByOwner(bookings[0].id, calendar.id);
  expect(await book(calendar.id)).toEqual({ ok: false, code: "full" });
  await cancelByOwner(bookings[1].id, calendar.id);
  expect((await book(calendar.id)).ok).toBe(true);
});

test.each([
  ["a past slot", daysLater(slot.startsAt, -14)],
  ["an hour outside the schedule", futureSlot(13).startsAt.getTime() + 3_600_000],
  ["not a slot start", slot.startsAt.getTime() + 15 * 60_000],
  ["an invalid date", NaN],
  ["a five-digit year", Date.UTC(10_000, 0, 5, 9)],
  ["the largest date", 8.64e15],
])("rejected: %s", async (_name, time) => {
  const { id } = await createCalendar(createSchedule());
  expect(await book(id, new Date(time))).toEqual({ ok: false, code: "unavailable" });
  expect(await db.booking.count({ where: { calendarId: id } })).toBe(0);
});

test("a distant date can be booked, and an unknown calendar cannot", async () => {
  const { id } = await createCalendar(createSchedule({ timezone: "UTC" }));
  expect((await book(id, new Date(Date.UTC(2099, 5, 1, 10)))).ok).toBe(true);
  expect(await book("unknown")).toEqual({ ok: false, code: "unavailable" });
});

describe("cancelling", () => {
  test.each([
    ["the client", "CLIENT"],
    ["the owner", "OWNER"],
  ])("by %s frees the place", async (_name, by) => {
    const { id } = await createCalendar(createSchedule({ capacity: 1 }));
    const client = await createClient();
    const result = await book(id, slot.startsAt, client.id);
    if (!result.ok) throw new Error(result.code);
    const cancel = () =>
      by === "CLIENT"
        ? cancelByClient(result.bookingId, client.id)
        : cancelByOwner(result.bookingId, id);

    expect(await cancel()).toBe(true);
    const saved = await db.booking.findUniqueOrThrow({ where: { id: result.bookingId } });
    expect(saved).toMatchObject({ ...names, status: "CANCELLED", cancelledBy: by });
    expect(saved.cancelledAt).toBeInstanceOf(Date);
    expect(await cancel()).toBe(false);
    // The same client may take the place again.
    expect((await book(id, slot.startsAt, client.id)).ok).toBe(true);
  });

  test("someone else's and past bookings stay", async () => {
    const calendar = await createCalendar(createSchedule({ workingDays: everyDay(0, 24) }));
    const other = await createCalendar(createSchedule());
    const [mine] = await addBookings(calendar.id, slot.startsAt);
    const [past] = await addBookings(calendar.id, daysLater(slot.startsAt, -14));

    expect(await cancelByClient(mine.id, (await createClient()).id)).toBe(false);
    expect(await cancelByOwner(mine.id, other.id)).toBe(false);
    expect(await cancelByClient(past.id, past.clientId)).toBe(false);
    expect(await cancelByOwner(past.id, calendar.id)).toBe(false);
    expect(await db.booking.count({ where: { calendarId: calendar.id, status: "ACTIVE" } })).toBe(2);
  });
});

test("simultaneous requests create one client, and a known one takes the new name", async () => {
  const phone = uniquePhone();
  const save = (firstName: string) => saveClient({ firstName, lastName: names.lastName, phone });
  const ids = await Promise.all(["А", "Б", "В", "Г", "Д"].map(save));
  expect(new Set(ids).size).toBe(1);
  expect(await save("Другое")).toBe(ids[0]);
  expect(await db.user.findUnique({ where: { phone } })).toMatchObject({ firstName: "Другое" });
});
