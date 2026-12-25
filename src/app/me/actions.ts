"use server";

import { revalidatePath } from "next/cache";
import { isId } from "@/lib/validation";
import { cancelByClient } from "@/server/booking";
import { requireUser } from "@/server/session";

/** False when the booking cannot be cancelled any more; the list is refreshed anyway. */
export async function cancelMyBooking(bookingId: unknown): Promise<boolean> {
  const user = await requireUser();
  const done = isId(bookingId) && (await cancelByClient(bookingId, user.id));
  revalidatePath("/me");
  return done;
}
