import { revalidatePath } from "next/cache";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { cancelClientBooking } from "@/app/admin/actions";
import { db } from "@/lib/db";
import { cancelByClient, cancelByOwner } from "@/server/booking";
import {
  getClientCancellations,
  getOwnerDays,
  getOwnerPast,
  PAST_PER_PAGE,
} from "@/server/owner-bookings";
import { signSession } from "@/server/session";
import {
  addBookings,
  createCalendar,
  createClient,
  createSchedule,
  daysLater,
  everyDay,
  futureSlot,
} from "../factories";

const session = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => session.token && { value: session.token } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => void (session.token = undefined));
afterAll(() => db.$disconnect());

const noon = futureSlot(12);
const HOUR_MS = 3_600_000;

test("bookings are grouped by day and slot, with names and phones", async () => {
  const { id } = await createCalendar(createSchedule());
  const other = await createCalendar(createSchedule());
  const later = daysLater(noon.startsAt, 1);
  const [next] = await addBookings(id, later);
  const group = [...(await addBookings(id, noon.startsAt)), ...(await addBookings(id, noon.startsAt))];
  const [early] = await addBookings(id, futureSlot(10).startsAt);
  await addBookings(id, noon.startsAt, 1, "CANCELLED");
  await addBookings(other.id, noon.startsAt);

  const days = await getOwnerDays(id, new Date());
  expect(days.map(({ date, slots }) => [date, slots.map((slot) => slot.startMinute)])).toEqual([
    [noon.date, [600, 720]],
    [expect.any(String), [720]],
  ]);
  const [first, second] = days[0].slots;
  expect(first.bookings.map((booking) => booking.id)).toEqual([early.id]);
  expect(second).toMatchObject({ capacity: 3, started: false });
  expect(second.bookings.map((booking) => booking.id)).toEqual(group.map((booking) => booking.id));
  expect(days[1].slots[0].bookings[0].id).toBe(next.id);
  const { phone } = await db.user.findUniqueOrThrow({ where: { id: early.clientId } });
  expect(first.bookings[0]).toEqual({
    id: early.id,
    startsAt: early.startsAt,
    cancelledAt: null,
    name: "Анна Лаврова",
    phone,
  });
});

test("bookings outside the schedule and over the limit stay visible", async () => {
  const { id } = await createCalendar(
    createSchedule({ workingDays: everyDay(12, 14), capacity: 1 }),
  );
  await addBookings(id, futureSlot(10).startsAt);
  await addBookings(id, noon.startsAt, 2);
  const [{ slots }] = await getOwnerDays(id, new Date());
  expect(slots.map(({ capacity, bookings }) => [capacity, bookings.length])).toEqual([
    [null, 1],
    [1, 2],
  ]);
});

test("a slot stays in the list until it ends", async () => {
  const { id } = await createCalendar(createSchedule());
  await addBookings(id, noon.startsAt);
  const at = async (offset: number) => {
    const days = await getOwnerDays(id, new Date(noon.startsAt.getTime() + offset));
    return days.flatMap((day) => day.slots.map((slot) => slot.started));
  };
  expect(await at(-1)).toEqual([false]);
  expect(await at(0)).toEqual([true]);
  expect(await at(HOUR_MS - 1)).toEqual([true]);
  expect(await at(HOUR_MS)).toEqual([]);
});

test("the owner sees which upcoming bookings clients have cancelled", async () => {
  const { id } = await createCalendar(createSchedule());
  const other = await createCalendar(createSchedule());
  const [first, second, again, active] = await addBookings(id, noon.startsAt, 4);
  const [byOwner] = await addBookings(id, noon.startsAt);
  const [foreign] = await addBookings(other.id, noon.startsAt);
  for (const { id: bookingId, clientId } of [first, second, again, foreign]) {
    expect(await cancelByClient(bookingId, clientId)).toBe(true);
  }
  await db.booking.update({
    where: { id: byOwner.id },
    data: { status: "CANCELLED", cancelledBy: "OWNER", cancelledAt: new Date() },
  });
  const rebook = (clientId: string) =>
    db.booking.create({
      data: { calendarId: id, clientId, startsAt: noon.startsAt, firstName: "А", lastName: "Л" },
    });
  // Booked again and kept: the place is taken, so there is nothing to tell.
  await rebook(again.clientId);
  // Cancelled twice: one line with the last cancellation.
  const repeated = await rebook(first.clientId);
  await cancelByClient(repeated.id, first.clientId);
  // Cancelled by the client, booked again and then cancelled by the owner.
  const removed = await rebook(foreign.clientId);
  await cancelByClient(removed.id, foreign.clientId);
  const removedAgain = await rebook(foreign.clientId);
  expect(await cancelByOwner(removedAgain.id, id)).toBe(true);

  const found = await getClientCancellations(id, new Date());
  expect(found.map((booking) => booking.id)).toEqual([repeated.id, second.id]);
  const { phone } = await db.user.findUniqueOrThrow({ where: { id: second.clientId } });
  expect(found[1]).toMatchObject({ phone, name: "Анна Лаврова", cancelledAt: expect.any(Date) });
  expect(await getClientCancellations(id, noon.startsAt)).toEqual([]);
  expect(active.status).toBe("ACTIVE");
});

test("finished bookings come in portions, the latest first", async () => {
  const { id: calendarId } = await createCalendar(createSchedule());
  const other = await createCalendar(createSchedule());
  const { id: clientId } = await createClient();
  const total = PAST_PER_PAGE + 2;
  // The portion ends in the middle of a group: 48 and 49 are shown, 50 and 51 are not.
  const startsAt = (index: number) => daysLater(noon.startsAt, -10 - Math.min(index, 48));
  await db.booking.createMany({
    data: Array.from({ length: total }, (_, index) => ({
      // Written in reverse, so the order cannot come from the table.
      id: `${calendarId}-${String(total - index).padStart(3, "0")}`,
      calendarId,
      clientId,
      firstName: "Анна",
      lastName: "Лаврова",
      startsAt: startsAt(total - 1 - index),
    })),
  });
  await addBookings(calendarId, startsAt(0), 1, "CANCELLED");
  await addBookings(calendarId, noon.startsAt);
  await addBookings(other.id, startsAt(0));

  const first = await getOwnerPast(calendarId, new Date(), 1);
  expect(first.total).toBe(total);
  const group = first.bookings.slice(48).map((booking) => booking.id);
  expect(group).toEqual([...group].sort());
  expect(first.nextId! > group[1]).toBe(true);
  expect(first.bookings).toHaveLength(PAST_PER_PAGE);
  for (const pages of [2, 1e9, Infinity]) {
    const all = await getOwnerPast(calendarId, new Date(), pages);
    expect(all.bookings.map((booking) => booking.startsAt)).toEqual(
      Array.from({ length: total }, (_, index) => startsAt(index)),
    );
    expect(all.nextId).toBeNull();
    expect(all.bookings[PAST_PER_PAGE].id).toBe(first.nextId);
  }
});

test("a booking becomes a past one for the owner when its hour ends", async () => {
  const { id } = await createCalendar(createSchedule());
  await addBookings(id, noon.startsAt);
  const at = async (offset: number) =>
    (await getOwnerPast(id, new Date(noon.startsAt.getTime() + offset), 1)).total;
  expect([await at(HOUR_MS - 1), await at(HOUR_MS)]).toEqual([0, 1]);
});

test("the owner cancels any booking of their calendar and no other", async () => {
  const mine = await createCalendar(createSchedule());
  const other = await createCalendar(createSchedule());
  const [booking] = await addBookings(mine.id, noon.startsAt);
  const [foreign] = await addBookings(other.id, noon.startsAt);
  const [past] = await addBookings(mine.id, new Date(Date.now() - HOUR_MS));

  session.token = await signSession(mine.ownerId);
  expect(await cancelClientBooking(foreign.id)).toBe(false);
  expect(await cancelClientBooking(past.id)).toBe(false);
  expect(await cancelClientBooking(undefined)).toBe(false);
  expect(await cancelClientBooking({ not: "" })).toBe(false);
  expect(await db.booking.count({ where: { calendarId: mine.id, status: "ACTIVE" } })).toBe(2);

  expect(await cancelClientBooking(booking.id)).toBe(true);
  expect(revalidatePath).toHaveBeenCalledWith("/admin");
  expect(await cancelClientBooking(booking.id)).toBe(false);
  const saved = await db.booking.findUniqueOrThrow({ where: { id: booking.id } });
  expect(saved).toMatchObject({ status: "CANCELLED", cancelledBy: "OWNER" });
  expect(await db.booking.count({ where: { id: foreign.id, status: "ACTIVE" } })).toBe(1);
});

test("a guest and a client cannot cancel as the owner", async () => {
  const { id } = await createCalendar(createSchedule());
  const [booking] = await addBookings(id, noon.startsAt);
  await expect(cancelClientBooking(booking.id)).rejects.toMatchObject({
    digest: expect.stringContaining(";/login;"),
  });
  session.token = await signSession((await createClient()).id);
  await expect(cancelClientBooking(booking.id)).rejects.toMatchObject({
    digest: expect.stringContaining(";/me;"),
  });
  expect(await db.booking.count({ where: { id: booking.id, status: "ACTIVE" } })).toBe(1);
});
