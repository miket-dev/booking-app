import { afterAll, expect, test } from "vitest";
import { addDays } from "@/lib/dates";
import { db } from "@/lib/db";
import { cancelByOwner } from "@/server/booking";
import { findFreeDay, getAvailability, getPublicCalendar } from "@/server/public-calendar";
import {
  addBookings,
  createCalendar,
  createSchedule,
  daysLater,
  everyDay,
  futureSlot,
} from "../factories";

afterAll(() => db.$disconnect());

const slot = futureSlot(12);

test("the public calendar has no private data", async () => {
  const calendar = await createCalendar(createSchedule(), null);
  const found = await getPublicCalendar(calendar.slug!);
  expect(found).toEqual({ id: calendar.id, name: "Ольга Ветрова", schedule: createSchedule() });
  expect(await getPublicCalendar("net-takogo")).toBeNull();
  expect(await getPublicCalendar("\0")).toBeNull();
});

test("free places follow each slot's limit, bookings and cancellations", async () => {
  const own = { weekday: slot.weekday, startMinute: slot.startMinute, capacity: 1 };
  const { id } = await createCalendar(createSchedule({ slotCapacities: [own] }));
  // Two bookings for one place: the owner lowered the limit.
  const [mine] = await addBookings(id, slot.startsAt, 2);
  const others = await addBookings(id, futureSlot(13).startsAt, 2);
  await cancelByOwner(others[0].id, id);
  // Another business is busy at the same time.
  await addBookings((await createCalendar(createSchedule())).id, slot.startsAt, 2);
  await addBookings((await createCalendar(createSchedule())).id, futureSlot(11).startsAt);

  const schedule = createSchedule({ slotCapacities: [own] });
  const load = (viewerId: string | null) =>
    getAvailability(id, schedule, viewerId, new Date(), slot.date, 1);
  const slots = await load(mine.clientId);
  expect(slots.map(({ startMinute, capacity, left, mine }) => [startMinute, capacity, left, mine])).toEqual([
    [600, 3, 3, false],
    [660, 3, 3, false],
    [720, 1, 0, true],
    [780, 3, 2, false],
  ]);
  expect(slots[2].startsAt).toBe(slot.startsAt.toISOString());
  expect((await load(null)).some((item) => item.mine)).toBe(false);
  expect(JSON.stringify(slots)).not.toContain(mine.clientId);
});

test("time that has already started is not offered", async () => {
  const { id } = await createCalendar(createSchedule());
  const slots = await getAvailability(id, createSchedule(), null, slot.startsAt, slot.date, 1);
  expect(slots.map((item) => item.startMinute)).toEqual([780]);
});

test("the nearest free day is found even after several full weeks", async () => {
  // One place a week, taken for the next five weeks.
  const schedule = createSchedule({
    capacity: 1,
    workingDays: [{ weekday: slot.weekday, startMinute: 720, endMinute: 780 }],
  });
  const { id } = await createCalendar(schedule);
  for (let week = 0; week < 5; week++) await addBookings(id, daysLater(slot.startsAt, week * 7));
  expect(await findFreeDay(id, schedule, null, new Date(), slot.date)).toBe(addDays(slot.date, 35));
  expect(await findFreeDay(id, schedule, null, new Date(), addDays(slot.date, 36))).toBe(
    addDays(slot.date, 42),
  );
});

test("a day where the viewer is already booked is not the nearest free one", async () => {
  const schedule = createSchedule({ workingDays: everyDay(12, 13) });
  const { id } = await createCalendar(schedule);
  const [{ clientId }] = await addBookings(id, slot.startsAt);
  const find = (viewerId: string | null) =>
    findFreeDay(id, schedule, viewerId, new Date(), slot.date);
  expect(await find(null)).toBe(slot.date);
  expect(await find(clientId)).toBe(addDays(slot.date, 1));
});

test("the search stops when nothing is free", async () => {
  const schedule = createSchedule({ workingDays: [] });
  const { id } = await createCalendar(createSchedule({ workingDays: everyDay(10, 11) }));
  expect(await findFreeDay(id, schedule, null, new Date(), slot.date)).toBeNull();
});
