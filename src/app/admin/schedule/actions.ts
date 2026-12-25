"use server";

import { revalidatePath } from "next/cache";
import { scheduleSchema } from "@/lib/validation";
import { saveSchedule, type SaveResult } from "@/server/schedule";
import { requireAdmin } from "@/server/session";

type ActionResult = SaveResult | { ok: false; code: "invalid"; message: string };

export async function save(input: unknown, confirmed: boolean): Promise<ActionResult> {
  const { calendar } = await requireAdmin();
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: "invalid", message: parsed.error.issues[0].message };
  }
  const result = await saveSchedule(calendar.id, parsed.data, confirmed === true);
  // The header shows the cabinet menu only after the first save.
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
