import { revalidatePath } from "next/cache";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { cancelMyBooking } from "@/app/me/actions";
import { db } from "@/lib/db";
import { cancelByClient, cancelByOwner } from "@/server/booking";
import { getClientBookings } from "@/server/client-bookings";
import { signSession } from "@/server/session";
import {
  addBookings,
  createCalendar,
  createClient,
  createSchedule,
  daysLater,
  futureSlot,
} from "../factories";

const session = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => session.token && { value: session.token } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  session.token = undefined;
});
afterAll(() => db.$disconnect());

const slot = futureSlot(12);

const add = (calendarId: string, clientId: string, startsAt: Date) =>
  db.booking.create({
    data: { calendarId, clientId, startsAt, firstName: "Анна", lastName: "Лаврова" },
  });

test("a client sees own bookings in every calendar, sorted into groups", async () => {
  const [yoga, tutor] = await Promise.all([
    createCalendar(createSchedule(), "Тихий час"),
    createCalendar(createSchedule({ timezone: "Asia/Vladivostok" }), null),
  ]);
  const { id: me } = await createClient();
  // Another person has the same three kinds of bookings.
  await addBookings(yoga.id, slot.startsAt);
  await addBookings(yoga.id, daysLater(slot.startsAt, -14));
  await addBookings(yoga.id, slot.startsAt, 1, "CANCELLED");
  const later = await add(tutor.id, me, daysLater(slot.startsAt, 1));
  const sooner = await add(yoga.id, me, slot.startsAt);
  const past = await add(yoga.id, me, daysLater(slot.startsAt, -14));
  const older = await add(yoga.id, me, daysLater(slot.startsAt, -15));
  const byOwner = await add(tutor.id, me, daysLater(slot.startsAt, 2));
  const byMe = await add(yoga.id, me, daysLater(slot.startsAt, 3));
  await cancelByOwner(byOwner.id, tutor.id);
  await cancelByClient(byMe.id, me);

  const found = await getClientBookings(me, new Date());
  expect(found.upcoming.map((booking) => booking.id)).toEqual([sooner.id, later.id]);
  expect(found.past.map((booking) => booking.id)).toEqual([past.id, older.id]);
  expect(found.cancelled.map(({ id, cancelledBy }) => [id, cancelledBy])).toEqual([
    [byMe.id, "CLIENT"],
    [byOwner.id, "OWNER"],
  ]);
  // 12:00 in Moscow is 19:00 in Vladivostok; nothing else about the owner is exposed.
  expect(found.upcoming[1]).toEqual({
    id: later.id,
    startsAt: later.startsAt,
    cancelledBy: null,
    date: expect.any(String),
    startMinute: 19 * 60,
    timezone: "Asia/Vladivostok",
    slug: tutor.slug,
    name: "Ольга Ветрова",
  });
});

test("the history holds the latest 50 bookings of each kind", async () => {
  const { id: calendarId } = await createCalendar(createSchedule());
  const { id: clientId } = await createClient();
  const person = { calendarId, clientId, firstName: "Анна", lastName: "Лаврова" };
  const rows = Array.from({ length: 51 }, (_, index) => ({
    ...person,
    startsAt: daysLater(slot.startsAt, -10 - index),
  }));
  await db.booking.createMany({ data: rows });
  await db.booking.createMany({ data: rows.map((row) => ({ ...row, status: "CANCELLED" })) });
  const { past, cancelled } = await getClientBookings(clientId, new Date());
  for (const list of [past, cancelled]) {
    expect(list).toHaveLength(50);
    expect(list[0].startsAt).toEqual(rows[0].startsAt);
  }
});

test("a booking that has started is a past one", async () => {
  const { id } = await createCalendar(createSchedule());
  const [booking] = await addBookings(id, slot.startsAt);
  const found = await getClientBookings(booking.clientId, slot.startsAt);
  expect([found.upcoming.length, found.past.length]).toEqual([0, 1]);
});

test("the action cancels only own upcoming bookings", async () => {
  const { id } = await createCalendar(createSchedule());
  const [mine] = await addBookings(id, slot.startsAt);
  const [other] = await addBookings(id, slot.startsAt);
  const past = await add(id, mine.clientId, daysLater(slot.startsAt, -14));

  await expect(cancelMyBooking(mine.id)).rejects.toMatchObject({
    digest: expect.stringContaining(";/login;"),
  });
  session.token = await signSession(mine.clientId);
  for (const wrong of [other.id, past.id, "unknown", { not: "x" }, undefined]) {
    expect(await cancelMyBooking(wrong)).toBe(false);
  }
  expect(await db.booking.count({ where: { calendarId: id, status: "ACTIVE" } })).toBe(3);
  expect(await cancelMyBooking(mine.id)).toBe(true);
  expect(await cancelMyBooking(mine.id)).toBe(false);
  expect(revalidatePath).toHaveBeenCalledWith("/me");
});
