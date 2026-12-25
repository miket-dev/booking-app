import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { bookAsGuest, bookAsUser } from "@/app/c/[slug]/actions";
import type { CodeFormState } from "@/lib/code-form-state";
import { db } from "@/lib/db";
import * as booking from "@/server/booking";
import * as webhookRequest from "@/server/webhook-request";
import { readSession, signSession } from "@/server/session";
import { addBookings, createCalendar, createClient, createSchedule, futureSlot } from "../factories";
import { uniquePhone } from "../phone";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => jar.has(name) && { value: jar.get(name) },
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));

// Outside a request there is no response to wait for; delivery has its own tests.
const later = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ after: later }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  jar.clear();
  later.mockClear();
});
afterAll(() => db.$disconnect());

const slot = futureSlot(12);
const startsAt = slot.startsAt.toISOString();
const START: CodeFormState = { step: "code", values: {}, errors: {}, attempt: 0 };

function createForm(fields: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

const fieldsOf = (slug: string, phone: string) => ({
  slug,
  startsAt,
  firstName: "Мария",
  lastName: "Котова",
  phone,
});
const redirectsTo = (path: string) => ({ digest: expect.stringContaining(path) });
const find = (calendarId: string) =>
  db.booking.findMany({ where: { calendarId }, include: { client: true } });

test("a new client books only with the right code", async () => {
  const { id, slug } = await createCalendar(createSchedule());
  const phone = uniquePhone();
  const fields = fieldsOf(slug!, phone);

  expect(await bookAsGuest(START, createForm(fields))).toMatchObject({ step: "code", errors: {} });
  const wrong = await bookAsGuest(START, createForm({ ...fields, code: "1234" }));
  expect(wrong.errors.code).toBeTruthy();
  expect(await db.user.count({ where: { phone } })).toBe(0);
  expect(jar.size).toBe(0);
  expect(later).not.toHaveBeenCalled();

  const done = bookAsGuest(START, createForm({ ...fields, code: "0000", capacity: "99" }));
  await expect(done).rejects.toMatchObject(redirectsTo(`/c/${slug}/done?id=`));
  expect(later).toHaveBeenCalledTimes(1);
  // What is left for later delivers the event of this very booking.
  const send = vi.spyOn(webhookRequest, "postJson").mockResolvedValue({ status: 200 });
  await later.mock.calls[0][0]();
  send.mockRestore();
  const deliveries = await db.webhookDelivery.findMany({ where: { booking: { calendarId: id } } });
  expect(deliveries.map(({ status }) => status)).toEqual(["DELIVERED"]);
  const [booking, ...rest] = await find(id);
  expect(rest).toEqual([]);
  expect(booking).toMatchObject({ firstName: "Мария", startsAt: slot.startsAt, client: { phone } });
  expect(await readSession(jar.get("session")!)).toBe(booking.clientId);
});

test("when the place is gone the client is signed in anyway", async () => {
  const { id, slug } = await createCalendar(createSchedule({ capacity: 1 }));
  await addBookings(id, slot.startsAt);
  const { phone } = await createClient();
  const state = await bookAsGuest(START, createForm({ ...fieldsOf(slug!, phone), code: "0000" }));
  expect(state).toMatchObject({ step: "stopped", reason: "full" });

  // The number is confirmed, so the name counts too.
  const { firstName } = await db.user.findUniqueOrThrow({ where: { phone } });
  expect(firstName).toBe("Мария");

  // The next try needs neither the form nor the code.
  const other = futureSlot(13).startsAt.toISOString();
  await expect(bookAsUser(slug, other)).rejects.toMatchObject(redirectsTo("/done?id="));
  expect(await bookAsUser(slug, other)).toEqual({ code: "duplicate" });
  expect((await find(id)).filter((booking) => booking.client.phone === phone)).toHaveLength(1);
});

test("the name typed last goes to the profile, earlier bookings keep theirs", async () => {
  const { id, slug } = await createCalendar(createSchedule());
  const { id: other, slug: otherSlug } = await createCalendar(createSchedule());
  const phone = uniquePhone();
  const first = createForm({ ...fieldsOf(slug!, phone), code: "0000" });
  await expect(bookAsGuest(START, first)).rejects.toMatchObject(redirectsTo("/done?id="));

  const renamed = { ...fieldsOf(otherSlug!, phone), firstName: "Маша", lastName: "Белова" };
  await bookAsGuest(START, createForm({ ...renamed, code: "1234" }));
  const profile = () =>
    db.user.findUniqueOrThrow({ where: { phone }, select: { firstName: true, lastName: true } });
  expect(await profile()).toEqual({ firstName: "Мария", lastName: "Котова" });

  const second = bookAsGuest(START, createForm({ ...renamed, code: "0000" }));
  await expect(second).rejects.toMatchObject(redirectsTo("/done?id="));
  expect(await profile()).toEqual({ firstName: "Маша", lastName: "Белова" });
  const [[before], [after]] = await Promise.all([find(id), find(other)]);
  expect([before.firstName, after.firstName]).toEqual(["Мария", "Маша"]);
  expect(after.clientId).toBe(before.clientId);
});

test("a busy calendar keeps the guest on the code step", async () => {
  const { slug } = await createCalendar(createSchedule());
  const spy = vi.spyOn(booking, "createBooking").mockResolvedValue({ ok: false, code: "busy" });
  const form = createForm({ ...fieldsOf(slug!, uniquePhone()), code: "0000" });
  const state = await bookAsGuest(START, form);
  spy.mockRestore();
  expect(state).toMatchObject({ step: "code", attempt: 1, errors: { form: expect.any(String) } });
});

test("crafted requests are refused", async () => {
  const { id, slug } = await createCalendar(createSchedule());
  expect(await bookAsUser(slug, startsAt)).toEqual({ code: "signed-out" });

  jar.set("session", await signSession((await createClient()).id));
  const nextMinute = new Date(slot.startsAt.getTime() + 60_000).toISOString();
  for (const [wrongSlug, wrongTime] of [
    ["net-takogo", startsAt],
    [slug, nextMinute],
    [slug, "завтра"],
    [slug, "+010000-01-04T09:00:00.000Z"],
    [{ not: "x" }, startsAt],
    [slug, undefined],
  ]) {
    expect(await bookAsUser(wrongSlug, wrongTime)).toEqual({ code: "unavailable" });
  }
  expect(await find(id)).toEqual([]);
});

test("a booking is shown only to its client", async () => {
  const { id } = await createCalendar(createSchedule());
  const [own] = await addBookings(id, slot.startsAt);
  expect(await booking.getClientBooking(own.id, own.clientId)).toMatchObject({
    startsAt: slot.startsAt,
    status: "ACTIVE",
  });
  expect(await booking.getClientBooking(own.id, (await createClient()).id)).toBeNull();
});
