import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { DeliveryStatus, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatTime } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import type { Slot } from "@/lib/slots";
import { decrypt, encrypt } from "./secret-box";
import { checkHost, parseWebhookUrl, postJson, type PostResult } from "./webhook-request";

// Pauses before the second and the third attempt.
const RETRY_DELAYS_MS = [1_000, 3_000];
const MAX_AGE_SECONDS = 5 * 60;

/** A new random secret, already encrypted for the database. */
export const createWebhookSecret = () => encrypt(randomBytes(32).toString("hex"));

type EventSource = {
  booking: { id: string; firstName: string; lastName: string; client: { phone: string } };
  slot: Slot;
  timezone: string;
  calendar: { slug: string | null; name: string };
};

/** Data for a new WebhookDelivery; the event is fixed at the moment of booking. */
export function createDelivery({ booking, slot, timezone, calendar }: EventSource) {
  const id = randomUUID();
  const payload = {
    // The receiver uses it to ignore repeated deliveries.
    event_id: id,
    event: "booking.created",
    created_at: new Date().toISOString(),
    booking: {
      id: booking.id,
      starts_at: slot.startsAt.toISOString(),
      date: slot.date,
      time: formatTime(slot.startMinute),
      timezone,
      duration_minutes: 60,
      format: slot.capacity > 1 ? "group" : "individual",
      max_participants: slot.capacity,
    },
    calendar,
    client: {
      first_name: booking.firstName,
      last_name: booking.lastName,
      phone: booking.client.phone,
    },
  };
  return { id, bookingId: booking.id, payload } satisfies Prisma.WebhookDeliveryUncheckedCreateInput;
}

export const signWebhook = (secret: string, timestamp: string, body: string) =>
  `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;

/** What a receiver has to do; the built-in one uses it. */
export function verifyWebhook(secret: string, headers: Headers, body: string, now = new Date()) {
  const timestamp = headers.get("X-Webhook-Timestamp") ?? "";
  const age = Math.abs(now.getTime() / 1000 - Number(timestamp));
  // An old request may be a recorded one that is being replayed.
  if (!timestamp || !(age <= MAX_AGE_SECONDS)) return false;
  const expected = Buffer.from(signWebhook(secret, timestamp, body));
  const actual = Buffer.from(headers.get("X-Webhook-Signature") ?? "");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const getBuiltInUrl = (calendarId: string) => `${getEnv().APP_URL}/api/mock-crm/${calendarId}`;

/** One attempt with the current address and secret. */
async function attemptDelivery(deliveryId: string, isLast: boolean): Promise<DeliveryStatus> {
  const { payload, booking } = await db.webhookDelivery.findUniqueOrThrow({
    where: { id: deliveryId },
    select: {
      payload: true,
      booking: {
        select: { calendar: { select: { id: true, webhookUrl: true, webhookSecret: true } } },
      },
    },
  });
  const { id, webhookUrl } = booking.calendar;
  const secret = decrypt(booking.calendar.webhookSecret);
  const url = webhookUrl ?? getBuiltInUrl(id);
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const result: PostResult | { error: "secret" } =
    secret === null
      ? { error: "secret" }
      : await postJson(new URL(url), body, {
          trusted: !webhookUrl,
          headers: {
            "X-Webhook-Timestamp": timestamp,
            "X-Webhook-Signature": signWebhook(secret, timestamp, body),
          },
        });

  const responseCode = "status" in result ? result.status : null;
  const delivered = responseCode !== null && responseCode >= 200 && responseCode < 300;
  const lastError = "error" in result ? result.error : delivered ? null : "status";
  // Trying again would not help until the owner changes the settings.
  const failed = isLast || lastError === "blocked" || lastError === "secret";
  const status = delivered ? "DELIVERED" : failed ? "FAILED" : "PENDING";
  const attempts = { increment: 1 };
  const { count } = await db.webhookDelivery.updateMany({
    // An event that was delivered once stays so, whatever happens to its copies.
    where: { id: deliveryId, ...(!delivered && { status: { not: "DELIVERED" } }) },
    data: { url, responseCode, lastError, status, attempts },
  });
  if (count === 0) {
    await db.webhookDelivery.update({ where: { id: deliveryId }, data: { attempts } });
  }
  return status;
}

async function isDelivered(id: string) {
  return (await db.webhookDelivery.count({ where: { id, status: "DELIVERED" } })) > 0;
}

/** Up to three attempts. Runs after the response, so it must never throw. */
export async function deliverWebhook(deliveryId: string, delays = RETRY_DELAYS_MS) {
  try {
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt - 1]));
        // The owner may have sent it by hand during the pause.
        if (await isDelivered(deliveryId)) return;
      }
      if ((await attemptDelivery(deliveryId, attempt === delays.length)) !== "PENDING") return;
    }
  } catch (error) {
    // The event stays PENDING and can be sent again by hand.
    console.error(`Webhook delivery ${deliveryId} was interrupted`, error);
  }
}

/** The same event once more. False when it is not in this calendar or not accepted. */
export async function resendDelivery(deliveryId: string, calendarId: string): Promise<boolean> {
  const own = await db.webhookDelivery.count({
    where: { id: deliveryId, booking: { calendarId } },
  });
  return own > 0 && (await attemptDelivery(deliveryId, true)) === "DELIVERED";
}

const LOG_LIMIT = 50;

/** The latest events of the calendar, newest first. */
export async function getDeliveries(calendarId: string) {
  return db.webhookDelivery.findMany({
    where: { booking: { calendarId } },
    orderBy: { createdAt: "desc" },
    take: LOG_LIMIT,
    select: {
      id: true,
      createdAt: true,
      status: true,
      attempts: true,
      url: true,
      responseCode: true,
      lastError: true,
      payload: true,
      booking: { select: { firstName: true, lastName: true, startsAt: true, status: true } },
    },
  });
}

export type Delivery = Awaited<ReturnType<typeof getDeliveries>>[number];

/** The secret is null when it cannot be decrypted; the owner has to replace it. */
export async function getWebhookSettings(calendarId: string) {
  const { webhookUrl, webhookSecret } = await db.calendar.findUniqueOrThrow({
    where: { id: calendarId },
    select: { webhookUrl: true, webhookSecret: true },
  });
  return { url: webhookUrl, secret: decrypt(webhookSecret) };
}

export type SaveUrlResult = { ok: true } | { ok: false; code: "invalid" | "blocked" | "not-found" };

/** An empty address switches back to the built-in receiver. */
export async function saveWebhookUrl(calendarId: string, value: string): Promise<SaveUrlResult> {
  let webhookUrl: string | null = null;
  if (value.trim()) {
    const url = parseWebhookUrl(value.trim());
    if (!url) return { ok: false, code: "invalid" };
    const host = await checkHost(url);
    if (host !== "ok") return { ok: false, code: host };
    webhookUrl = url.href;
  }
  await db.calendar.update({ where: { id: calendarId }, data: { webhookUrl } });
  return { ok: true };
}

/** The old secret stops working at once. */
export async function replaceWebhookSecret(calendarId: string) {
  await db.calendar.update({
    where: { id: calendarId },
    data: { webhookSecret: createWebhookSecret() },
  });
}
