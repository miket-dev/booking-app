import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, test, vi } from "vitest";
import { db } from "@/lib/db";
import { generateSlots, localDate, type Schedule } from "@/lib/slots";
import { withCalendarLock } from "@/server/calendar-lock";
import { getSchedule, saveSchedule } from "@/server/schedule";
import { uniquePhone } from "../phone";

afterAll(() => db.$disconnect());

const TIMEZONE = "Europe/Moscow";
const everyDay = (startHour: number, endHour: number) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    startMinute: startHour * 60,
    endMinute: endHour * 60,
  }));

const createSchedule = (overrides: Partial<Schedule> = {}): Schedule => ({
  timezone: TIMEZONE,
  capacity: 3,
  workingDays: everyDay(10, 14),
  slotCapacities: [],
  ...overrides,
});

async function createCalendar(businessName: string | null = randomUUID()) {
  const user = await db.user.create({
    data: {
      phone: uniquePhone(),
      firstName: "Ольга",
      lastName: "Ветрова",
      calendar: { create: { businessName, timezone: TIMEZONE, webhookSecret: "secret" } },
    },
    include: { calendar: true },
  });
  return user.calendar!.id;
}

async function book(calendarId: string, startsAt: Date, count: number, status = "ACTIVE" as const) {
  for (let index = 0; index < count; index++) {
    const person = { firstName: "Анна", lastName: "Лаврова" };
    await db.booking.create({
      data: {
        ...person,
        startsAt,
        status,
        calendar: { connect: { id: calendarId } },
        client: { create: { ...person, phone: uniquePhone() } },
      },
    });
  }
}

/** A slot at this hour a week from now, with its weekday. */
function futureSlot(hour: number) {
  const now = new Date();
  const from = localDate(new Date(now.getTime() + 7 * 86_400_000), TIMEZONE);
  const slot = generateSlots(createSchedule(), now, from, 1).find(
    ({ startMinute }) => startMinute === hour * 60,
  )!;
  const weekday = new Date(slot.date).getUTCDay() || 7;
  return { ...slot, weekday };
}

const load = async (id: string) => ({
  slug: (await db.calendar.findUniqueOrThrow({ where: { id } })).slug,
  schedule: await getSchedule(id),
});

test("the first save creates the link, later ones keep it and replace the rest", async () => {
  const id = await createCalendar(`Тихий час ${randomUUID().slice(0, 8)}`);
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
  const ids = await Promise.all(Array.from({ length: 4 }, () => createCalendar(name)));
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
    const id = await createCalendar();
    await saveSchedule(id, createSchedule(), false);
    await book(id, slot.startsAt, 2);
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
    const id = await createCalendar();
    await saveSchedule(id, createSchedule(), false);
    await book(id, slot.startsAt, 2);
    const lowered = { slotCapacities: [{ ...atSlot, capacity: 1 }] };
    await saveSchedule(id, createSchedule(lowered), true);
    const wider = createSchedule({ ...lowered, workingDays: everyDay(9, 15) });
    expect(await saveSchedule(id, wider, false)).toMatchObject({ ok: true });
  });
});

test("no warning for past, cancelled and still fitting bookings", async () => {
  const id = await createCalendar();
  await saveSchedule(id, createSchedule(), false);
  const slot = futureSlot(12);
  await book(id, new Date(slot.startsAt.getTime() - 14 * 86_400_000), 3);
  await book(id, slot.startsAt, 2);
  const other = futureSlot(13);
  await book(id, other.startsAt, 3, "CANCELLED" as "ACTIVE");

  expect(await saveSchedule(id, createSchedule({ capacity: 2 }), false)).toMatchObject({ ok: true });
  expect(await saveSchedule(id, createSchedule({ capacity: 9 }), false)).toMatchObject({ ok: true });
});

test("saving waits for a booking being made and then sees it", async () => {
  const id = await createCalendar();
  await saveSchedule(id, createSchedule(), false);
  const slot = futureSlot(12);
  const client = await db.user.create({
    data: { firstName: "Анна", lastName: "Лаврова", phone: uniquePhone() },
  });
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
  const id = await createCalendar();
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Calendar" WHERE id = ${id} FOR UPDATE`;
    const run = vi.fn();
    expect(await withCalendarLock(id, run, 100)).toEqual({ ok: false, code: "busy" });
    expect(run).not.toHaveBeenCalled();
  });
  // The connection goes back to the pool in a working state.
  expect(await withCalendarLock(id, async () => "done")).toBe("done");
});
