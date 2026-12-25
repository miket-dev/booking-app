import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, test, vi } from "vitest";
import { db } from "@/lib/db";
import type { Schedule } from "@/lib/slots";
import { withCalendarLock } from "@/server/calendar-lock";
import { getSchedule, saveSchedule } from "@/server/schedule";
import {
  addBookings,
  createCalendar,
  createClient,
  createSchedule,
  daysLater,
  everyDay,
  futureSlot,
} from "../factories";

afterAll(() => db.$disconnect());

const load = async (id: string) => ({
  slug: (await db.calendar.findUniqueOrThrow({ where: { id } })).slug,
  schedule: await getSchedule(id),
});

test("the first save creates the link, later ones keep it and replace the rest", async () => {
  const { id } = await createCalendar(null, `Тихий час ${randomUUID().slice(0, 8)}`);
  const own = [{ weekday: 2, startMinute: 720, capacity: 1 }];
  expect(await saveSchedule(id, createSchedule({ slotCapacities: own }), false)).toEqual({
    ok: true,
    first: true,
  });
  const first = await load(id);
  expect(first.slug).toMatch(/^tihiy-chas-/);
  expect(first.schedule).toEqual(createSchedule({ slotCapacities: own }));

  const next = createSchedule({ timezone: "Asia/Tbilisi", capacity: 1, workingDays: [everyDay(0, 24)[0]] });
  expect(await saveSchedule(id, next, false)).toEqual({ ok: true, first: false });
  expect(await load(id)).toEqual({ slug: first.slug, schedule: next });
});

test("equal names get different links, even when saved at the same moment", async () => {
  const name = `z${randomUUID().slice(0, 8)}`;
  const calendars = await Promise.all(
    Array.from({ length: 4 }, () => createCalendar(null, name)),
  );
  const ids = calendars.map((calendar) => calendar.id);
  await Promise.all(ids.map((id) => saveSchedule(id, createSchedule(), false)));
  const slugs = await Promise.all(ids.map(async (id) => (await load(id)).slug));
  expect(slugs.sort()).toEqual([name, `${name}-2`, `${name}-3`, `${name}-4`]);
});

describe("a change that affects future bookings", () => {
  const slot = futureSlot(12);
  const atSlot = { weekday: slot.weekday, startMinute: slot.startMinute };

  const changes: [string, Partial<Schedule>, number][] = [
    ["the slot gets a lower limit", { slotCapacities: [{ ...atSlot, capacity: 1 }] }, 1],
    ["the default limit is lowered", { capacity: 1 }, 1],
    ["hours are cut", { workingDays: everyDay(13, 14) }, 0],
    [
      "the day becomes a day off",
      { workingDays: everyDay(10, 14).filter((day) => day.weekday !== slot.weekday) },
      0,
    ],
    ["the timezone changes", { timezone: "Asia/Vladivostok" }, 0],
  ];

  test.each(changes)("needs confirmation: %s", async (_name, change, capacity) => {
    const { id } = await createCalendar();
    await saveSchedule(id, createSchedule(), false);
    await addBookings(id, slot.startsAt, 2);
    const before = await load(id);

    expect(await saveSchedule(id, createSchedule(change), false)).toEqual({
      ok: false,
      code: "affected",
      slots: [{ date: slot.date, startMinute: slot.startMinute, bookings: 2, capacity }],
    });
    expect(await load(id)).toEqual(before);

    expect(await saveSchedule(id, createSchedule(change), true)).toEqual({ ok: true, first: false });
    expect((await load(id)).schedule).toEqual(createSchedule(change));
    expect(await db.booking.count({ where: { calendarId: id, status: "ACTIVE" } })).toBe(2);
  });

  test("a slot accepted earlier does not raise the warning again", async () => {
    const { id } = await createCalendar();
    await saveSchedule(id, createSchedule(), false);
    await addBookings(id, slot.startsAt, 2);
    const lowered = { slotCapacities: [{ ...atSlot, capacity: 1 }] };
    await saveSchedule(id, createSchedule(lowered), true);
    const wider = createSchedule({ ...lowered, workingDays: everyDay(9, 15) });
    expect(await saveSchedule(id, wider, false)).toMatchObject({ ok: true });
  });
});

test("no warning for past, cancelled and still fitting bookings", async () => {
  const { id } = await createCalendar();
  await saveSchedule(id, createSchedule(), false);
  const slot = futureSlot(12);
  await addBookings(id, daysLater(slot.startsAt, -14), 3);
  await addBookings(id, slot.startsAt, 2);
  const other = futureSlot(13);
  await addBookings(id, other.startsAt, 3, "CANCELLED");

  expect(await saveSchedule(id, createSchedule({ capacity: 2 }), false)).toMatchObject({ ok: true });
  expect(await saveSchedule(id, createSchedule({ capacity: 9 }), false)).toMatchObject({ ok: true });
});

test("saving waits for a booking being made and then sees it", async () => {
  const { id } = await createCalendar();
  await saveSchedule(id, createSchedule(), false);
  const slot = futureSlot(12);
  const client = await createClient();
  let saving: Promise<unknown> | undefined;
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Calendar" WHERE id = ${id} FOR UPDATE`;
    const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
    saving = saveSchedule(id, createSchedule({ workingDays: everyDay(13, 14) }), false);
    await expect
      .poll(async () => {
        const [{ count }] = await db.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))`;
        return count;
      })
      .toBe(1);
    await tx.booking.create({
      data: {
        firstName: "Анна",
        lastName: "Лаврова",
        calendarId: id,
        clientId: client.id,
        startsAt: slot.startsAt,
      },
    });
  });
  expect(await saving).toMatchObject({ code: "affected", slots: [{ bookings: 1 }] });
});

test("a long wait for the calendar ends with a refusal", async () => {
  const { id } = await createCalendar();
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Calendar" WHERE id = ${id} FOR UPDATE`;
    const run = vi.fn();
    expect(await withCalendarLock(id, run, 100)).toEqual({ ok: false, code: "busy" });
    expect(run).not.toHaveBeenCalled();
  });
  // The connection goes back to the pool in a working state.
  expect(await withCalendarLock(id, async () => "done")).toBe("done");
});
