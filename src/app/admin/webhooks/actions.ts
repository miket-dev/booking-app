"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/session";
import {
  replaceWebhookSecret,
  resendDelivery,
  saveWebhookUrl,
  type SaveUrlResult,
} from "@/server/webhook";

export async function saveUrl(value: unknown): Promise<SaveUrlResult> {
  const { calendar } = await requireAdmin();
  if (typeof value !== "string") return { ok: false, code: "invalid" };
  const result = await saveWebhookUrl(calendar.id, value);
  if (result.ok) revalidatePath("/admin/webhooks");
  return result;
}

export async function replaceSecret() {
  const { calendar } = await requireAdmin();
  await replaceWebhookSecret(calendar.id);
  revalidatePath("/admin/webhooks");
}

/** Whether the external system has accepted the event this time. */
export async function resend(deliveryId: unknown): Promise<boolean> {
  const { calendar } = await requireAdmin();
  const id = z.uuid().safeParse(deliveryId);
  const done = id.success && (await resendDelivery(id.data, calendar.id));
  revalidatePath("/admin/webhooks");
  return done;
}
