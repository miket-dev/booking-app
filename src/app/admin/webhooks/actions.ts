"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/session";
import { replaceWebhookSecret, saveWebhookUrl, type SaveUrlResult } from "@/server/webhook";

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
