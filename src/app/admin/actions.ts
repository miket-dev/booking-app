"use server";

import { revalidatePath } from "next/cache";
import { isId } from "@/lib/validation";
import { cancelByOwner } from "@/server/booking";
import { requireAdmin } from "@/server/session";

/** False when the booking cannot be cancelled any more; the list is refreshed anyway. */
export async function cancelClientBooking(bookingId: unknown): Promise<boolean> {
  const { calendar } = await requireAdmin();
  const done = isId(bookingId) && (await cancelByOwner(bookingId, calendar.id));
  revalidatePath("/admin");
  return done;
}
