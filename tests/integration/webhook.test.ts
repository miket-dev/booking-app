import { revalidatePath } from "next/cache";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { replaceSecret, resend, saveUrl } from "@/app/admin/webhooks/actions";
import { POST } from "@/app/api/mock-crm/[calendarId]/route";
import { db } from "@/lib/db";
import { createBooking } from "@/server/booking";
import { encrypt } from "@/server/secret-box";
import { signSession } from "@/server/session";
import {
  deliverWebhook,
  getDeliveries,
  getWebhookSettings,
  signWebhook,
  verifyWebhook,
} from "@/server/webhook";
import { checkHost, postJson, type PostResult } from "@/server/webhook-request";
import { createCalendar, createClient, createSchedule, futureSlot } from "../factories";

vi.mock("@/server/webhook-request", async (load) => ({
  ...(await load<typeof import("@/server/webhook-request")>()),
  postJson: vi.fn(),
  checkHost: vi.fn(),
}));
const session = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => session.token && { value: session.token } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const answer = (...results: PostResult[]) => {
  for (const result of results) vi.mocked(postJson).mockResolvedValueOnce(result);
};

beforeEach(() => {
  session.token = undefined;
  vi.mocked(postJson).mockReset();
  vi.mocked(checkHost).mockReset().mockResolvedValue("ok");
});
afterAll(() => db.$disconnect());

const slot = futureSlot(12);
const URL_OWN = "https://crm.example/hooks";

async function book(capacity = 3) {
  const calendar = await createCalendar(createSchedule({ capacity }), "Тихий час");
  const client = await createClient();
  const input = { calendarId: calendar.id, clientId: client.id, startsAt: slot.startsAt };
  const result = await createBooking({ ...input, firstName: "Мария", lastName: "Котова" });
  if (!result.ok) throw new Error(result.code);
  return { calendar, client, ...result };
}

const load = (id: string) => db.webhookDelivery.findUniqueOrThrow({ where: { id } });
const lastCall = () => {
  const [url, body, { headers, trusted }] = vi.mocked(postJson).mock.lastCall!;
  return { url: url.href, body, headers: new Headers(headers), trusted };
};

test("a booking creates one event with everything about it", async () => {
  const { calendar, client, bookingId, deliveryId } = await book();
  const deliveries = await db.webhookDelivery.findMany({ where: { bookingId } });
  expect(deliveries).toHaveLength(1);
  expect(deliveries[0]).toMatchObject({ id: deliveryId, status: "PENDING", attempts: 0, url: null });
  expect(deliveries[0].payload).toEqual({
    event_id: deliveryId,
    event: "booking.created",
    created_at: expect.any(String),
    booking: {
      id: bookingId,
      starts_at: slot.startsAt.toISOString(),
      date: slot.date,
      time: "12:00",
      timezone: "Europe/Moscow",
      duration_minutes: 60,
      format: "group",
      max_participants: 3,
    },
    calendar: { slug: calendar.slug, name: "Тихий час" },
    client: { first_name: "Мария", last_name: "Котова", phone: client.phone },
  });
});

test("a refused booking creates no event", async () => {
  const { calendar, client } = await book();
  const again = { calendarId: calendar.id, clientId: client.id, startsAt: slot.startsAt };
  await createBooking({ ...again, firstName: "Мария", lastName: "Котова" });
  const where = { booking: { calendarId: calendar.id } };
  expect(await db.webhookDelivery.count({ where })).toBe(1);
});

const receive = (calendarId: string, headers: Headers, body: string) => {
  headers.set("Content-Length", String(Buffer.byteLength(body)));
  const request = new Request("https://zapishis.example/", { method: "POST", headers, body });
  return POST(request, { params: Promise.resolve({ calendarId }) });
};

// What a sender with the secret from the factory would add.
const signed = (time: number, body = "{}") => {
  const timestamp = String(Math.floor(time / 1000));
  return new Headers({
    "X-Webhook-Timestamp": timestamp,
    "X-Webhook-Signature": signWebhook("secret", timestamp, body),
  });
};

describe("delivery", () => {
  test("goes to the owner's address, signed with the calendar's own secret", async () => {
    const { calendar, deliveryId } = await book(1);
    await db.calendar.update({
      where: { id: calendar.id },
      data: { webhookUrl: URL_OWN, webhookSecret: encrypt("own-secret") },
    });
    answer({ status: 204 });
    await deliverWebhook(deliveryId, [0, 0]);

    const { url, body, headers, trusted } = lastCall();
    expect([url, trusted]).toEqual([URL_OWN, false]);
    expect(verifyWebhook("own-secret", headers, body)).toBe(true);
    expect(verifyWebhook("secret", headers, body)).toBe(false);
    expect(JSON.parse(body)).toEqual((await load(deliveryId)).payload);
    expect(await load(deliveryId)).toMatchObject({
      status: "DELIVERED",
      attempts: 1,
      responseCode: 204,
      lastError: null,
      url: URL_OWN,
    });
  });

  test("is repeated and succeeds on the second attempt", async () => {
    const { deliveryId } = await book();
    answer({ status: 503 });
    vi.mocked(postJson).mockImplementationOnce(async () => {
      expect(await load(deliveryId)).toMatchObject({ status: "PENDING", attempts: 1, responseCode: 503 });
      return { status: 200 };
    });
    await deliverWebhook(deliveryId, [0, 0]);
    expect(await load(deliveryId)).toMatchObject({ status: "DELIVERED", attempts: 2, lastError: null });
  });

  test("fails after three attempts, and the booking stays", async () => {
    const { deliveryId, bookingId } = await book();
    answer({ status: 302 }, { error: "network" }, { error: "timeout" });
    await deliverWebhook(deliveryId, [0, 0]);
    expect(postJson).toHaveBeenCalledTimes(3);
    expect(await load(deliveryId)).toMatchObject({
      status: "FAILED",
      attempts: 3,
      responseCode: null,
      lastError: "timeout",
    });
    expect((await db.booking.findUnique({ where: { id: bookingId } }))!.status).toBe("ACTIVE");
  });

  test("waits longer before each of the three usual attempts", async () => {
    const { deliveryId } = await book();
    const pauses: number[] = [];
    const real = globalThis.setTimeout;
    // The database driver has timers of its own; only the pauses are skipped.
    const skip = (run: () => void, delay = 0) => {
      if (delay !== 1_000 && delay !== 3_000) return real(run, delay);
      pauses.push(delay);
      return real(run, 0);
    };
    const timer = vi.spyOn(globalThis, "setTimeout").mockImplementation(skip as typeof setTimeout);
    answer({ status: 500 }, { status: 500 }, { status: 500 });
    await deliverWebhook(deliveryId);
    timer.mockRestore();
    expect(pauses).toEqual([1_000, 3_000]);
    expect((await load(deliveryId)).attempts).toBe(3);
  });

  test("a forbidden address is not tried again", async () => {
    const { deliveryId } = await book();
    answer({ error: "blocked" });
    await deliverWebhook(deliveryId, [0, 0]);
    expect(postJson).toHaveBeenCalledTimes(1);
    expect(await load(deliveryId)).toMatchObject({ status: "FAILED", lastError: "blocked" });
  });

  test("never throws, because nobody waits for it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(deliverWebhook("unknown", [])).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});

describe("the built-in receiver", () => {
  test("accepts what the service sends without an own address", async () => {
    const { calendar, deliveryId } = await book();
    answer({ status: 200 });
    await deliverWebhook(deliveryId, []);
    const { url, body, headers, trusted } = lastCall();
    expect(url).toBe(`https://zapishis.example/api/mock-crm/${calendar.id}`);
    expect(trusted).toBe(true);
    expect((await receive(calendar.id, headers, body)).status).toBe(200);
    expect((await receive(calendar.id, headers, `${body} `)).status).toBe(401);
    expect((await receive("unknown", headers, body)).status).toBe(401);
  });

  test("refuses missing, old and oversized requests", async () => {
    const { id } = await createCalendar(createSchedule());
    expect((await receive(id, signed(Date.now()), "{}")).status).toBe(200);
    expect((await receive(id, new Headers(), "{}")).status).toBe(401);
    expect((await receive(id, signed(Date.now() - 6 * 60_000), "{}")).status).toBe(401);
    expect((await receive(id, signed(Date.now() + 6 * 60_000), "{}")).status).toBe(401);
    expect((await receive(id, signed(NaN), "{}")).status).toBe(401);
    const large = "x".repeat(20_001);
    expect((await receive(id, signed(Date.now(), large), large)).status).toBe(413);
  });
});

test("a secret that cannot be read stops sending until it is replaced", async () => {
  const { calendar, deliveryId } = await book();
  await db.calendar.update({ where: { id: calendar.id }, data: { webhookSecret: "unreadable" } });
  answer({ status: 200 });
  await deliverWebhook(deliveryId, [0, 0]);
  expect(postJson).not.toHaveBeenCalled();
  expect(await load(deliveryId)).toMatchObject({ status: "FAILED", attempts: 1, lastError: "secret" });
  expect((await getWebhookSettings(calendar.id)).secret).toBeNull();
  expect((await receive(calendar.id, signed(Date.now()), "{}")).status).toBe(401);

  session.token = await signSession(calendar.ownerId);
  await replaceSecret();
  expect(await resend(deliveryId)).toBe(true);
});

describe("settings", () => {
  test("belong to the calendar from the session", async () => {
    const [mine, other] = [await createCalendar(createSchedule()), await createCalendar(createSchedule())];
    session.token = await signSession(mine.ownerId);
    expect(await saveUrl(` ${URL_OWN} `)).toEqual({ ok: true });
    await replaceSecret();
    const settings = await getWebhookSettings(mine.id);
    expect(settings.url).toBe(URL_OWN);
    expect(settings.secret).toMatch(/^[0-9a-f]{64}$/);
    // The database itself does not give the secret away.
    const stored = await db.calendar.findUniqueOrThrow({ where: { id: mine.id } });
    expect(stored.webhookSecret).not.toContain(settings.secret);
    expect(await getWebhookSettings(other.id)).toEqual({ url: null, secret: "secret" });
    expect(revalidatePath).toHaveBeenCalledWith("/admin/webhooks");

    expect(await saveUrl("")).toEqual({ ok: true });
    expect((await getWebhookSettings(mine.id)).url).toBeNull();
  });

  test("a wrong address changes nothing", async () => {
    const { id, ownerId } = await createCalendar(createSchedule());
    session.token = await signSession(ownerId);
    await saveUrl(URL_OWN);
    expect(await saveUrl("http://crm.example/")).toEqual({ ok: false, code: "invalid" });
    expect(await saveUrl(undefined)).toEqual({ ok: false, code: "invalid" });
    vi.mocked(checkHost).mockResolvedValue("blocked");
    expect(await saveUrl("https://inside.example/")).toEqual({ ok: false, code: "blocked" });
    expect((await getWebhookSettings(id)).url).toBe(URL_OWN);
  });

  test("a guest and a client cannot reach them", async () => {
    const login = { digest: expect.stringContaining(";/login;") };
    await expect(saveUrl(URL_OWN)).rejects.toMatchObject(login);
    await expect(replaceSecret()).rejects.toMatchObject(login);
    session.token = await signSession((await createClient()).id);
    await expect(replaceSecret()).rejects.toMatchObject({ digest: expect.stringContaining(";/me;") });
  });
});

describe("the journal", () => {
  test("shows only this calendar, newest first, without the secret", async () => {
    const { calendar, deliveryId } = await book();
    await book();
    const client = await createClient();
    const next = await createBooking({
      calendarId: calendar.id,
      clientId: client.id,
      startsAt: slot.startsAt,
      firstName: "Игорь",
      lastName: "Дым",
    });
    const log = await getDeliveries(calendar.id);
    expect(log.map(({ id }) => id)).toEqual([next.ok && next.deliveryId, deliveryId]);
    expect(log[0].booking.firstName).toBe("Игорь");
    expect(JSON.stringify(log)).not.toContain("ecret");
  });

  test("holds the latest 50 events", async () => {
    const { id: calendarId } = await createCalendar(createSchedule());
    const { id: clientId } = await createClient();
    const numbers = Array.from({ length: 51 }, (_, index) => index);
    const booking = { calendarId, clientId, firstName: "Анна", lastName: "Л", startsAt: slot.startsAt };
    const idOf = (number: number) => `${calendarId}-${number}`;
    await db.booking.createMany({ data: numbers.map((number) => ({ ...booking, id: idOf(number) })) });
    // Written in an order that has nothing to do with time.
    const moment = (number: number) => new Date(Date.UTC(2026, 0, 1, 0, (number * 7) % 51));
    await db.webhookDelivery.createMany({
      data: numbers.map((number) => ({
        bookingId: idOf(number),
        payload: {},
        createdAt: moment(number),
      })),
    });
    const times = (await getDeliveries(calendarId)).map(({ createdAt }) => createdAt.getUTCMinutes());
    expect(times).toEqual(numbers.slice(1).reverse());
  });

  test("a failed event is sent again to the new address as it was", async () => {
    const { calendar, deliveryId } = await book();
    answer({ status: 500 });
    await deliverWebhook(deliveryId, []);
    const first = lastCall().body;

    session.token = await signSession(calendar.ownerId);
    answer({ error: "timeout" });
    expect(await resend(deliveryId)).toBe(false);
    expect(await load(deliveryId)).toMatchObject({ status: "FAILED", attempts: 2, lastError: "timeout" });

    await saveUrl(URL_OWN);
    await replaceSecret();
    const { secret } = await getWebhookSettings(calendar.id);
    answer({ status: 201 });
    expect(await resend(deliveryId)).toBe(true);
    const { url, body, headers } = lastCall();
    expect([url, body]).toEqual([URL_OWN, first]);
    expect(verifyWebhook(secret!, headers, body)).toBe(true);
    expect(await load(deliveryId)).toMatchObject({ status: "DELIVERED", attempts: 3, responseCode: 201 });
  });

  test("a delivered event stays delivered", async () => {
    const { calendar, deliveryId } = await book();
    answer({ status: 200 });
    await deliverWebhook(deliveryId, []);
    session.token = await signSession(calendar.ownerId);
    answer({ status: 500 });
    expect(await resend(deliveryId)).toBe(false);
    expect(await load(deliveryId)).toMatchObject({
      status: "DELIVERED",
      responseCode: 200,
      attempts: 2,
    });
  });

  test("automatic attempts stop once the owner has delivered the event", async () => {
    const { calendar, deliveryId } = await book();
    session.token = await signSession(calendar.ownerId);
    vi.mocked(postJson).mockImplementationOnce(async () => {
      answer({ status: 200 });
      expect(await resend(deliveryId)).toBe(true);
      return { error: "network" };
    });
    await deliverWebhook(deliveryId, [0, 0]);
    expect(postJson).toHaveBeenCalledTimes(2);
    expect((await load(deliveryId)).status).toBe("DELIVERED");
  });

  test("another calendar's event cannot be sent", async () => {
    const { deliveryId } = await book();
    await expect(resend(deliveryId)).rejects.toMatchObject({
      digest: expect.stringContaining(";/login;"),
    });
    session.token = await signSession((await createCalendar(createSchedule())).ownerId);
    for (const wrong of [deliveryId, "\0", undefined, { not: "x" }]) {
      expect(await resend(wrong)).toBe(false);
    }
    expect(postJson).not.toHaveBeenCalled();
  });
});
