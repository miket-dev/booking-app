"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { CodeFormState } from "@/lib/code-form-state";
import { bookingSchema, slotSchema } from "@/lib/validation";
import { findOrCreateClient } from "@/server/auth";
import { createBooking, type BookingResult } from "@/server/booking";
import { confirmPhone } from "@/server/code-form";
import { getPublicCalendar } from "@/server/public-calendar";
import { createSession, getCurrentUser } from "@/server/session";
import { deliverWebhook } from "@/server/webhook";

type Refusal = Exclude<BookingResult, { ok: true }>["code"];
type Client = { id: string; firstName: string; lastName: string };

/** Redirects on success, otherwise returns the reason. */
async function placeBooking(slug: string, startsAt: Date, client: Client): Promise<Refusal> {
  const calendar = await getPublicCalendar(slug);
  if (!calendar) return "unavailable";
  const { id: clientId, firstName, lastName } = client;
  const result = await createBooking({
    calendarId: calendar.id,
    clientId,
    firstName,
    lastName,
    startsAt,
  });
  if (!result.ok) return result.code;
  // The client does not wait for the external system.
  after(() => deliverWebhook(result.deliveryId));
  // Without it the Back button would show this time as free.
  revalidatePath(`/c/${slug}`);
  redirect(`/c/${slug}/done?id=${result.bookingId}`);
}

export async function bookAsGuest(previous: CodeFormState, formData: FormData): Promise<CodeFormState> {
  const confirmed = await confirmPhone(bookingSchema, previous, formData);
  if ("state" in confirmed) return confirmed.state;

  const { slug, startsAt, ...person } = confirmed.data;
  const id = await findOrCreateClient(person);
  // Signed in even if the place is gone: the next try needs no form and no code.
  await createSession(id);
  const code = await placeBooking(slug, startsAt, { ...person, id });
  if (code === "busy") {
    const errors = { form: "Не удалось записаться. Попробуйте ещё раз" };
    return { ...previous, attempt: previous.attempt + 1, errors };
  }
  return { step: "stopped", reason: code, values: {}, errors: {}, attempt: previous.attempt + 1 };
}

export async function bookAsUser(
  slug: unknown,
  startsAt: unknown,
): Promise<{ code: Refusal | "signed-out" }> {
  const user = await getCurrentUser();
  // The login page would lose the chosen time; the form with the code does not.
  if (!user) return { code: "signed-out" };
  const slot = slotSchema.safeParse({ slug, startsAt });
  if (!slot.success) return { code: "unavailable" };
  return { code: await placeBooking(slot.data.slug, slot.data.startsAt, user) };
}
