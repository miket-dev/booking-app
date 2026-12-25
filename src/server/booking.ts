import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { bookableSlotAt } from "@/lib/slots";
import { withCalendarLock, type Busy } from "./calendar-lock";
import { scheduleSelect } from "./schedule";

// Later dates have five-digit years, which no page can show.
const LAST_YEAR = 9998;

export type NewBooking = {
  calendarId: string;
  clientId: string;
  firstName: string;
  lastName: string;
  startsAt: Date;
};

export type BookingResult =
  | { ok: true; bookingId: string }
  | { ok: false; code: "unavailable" | "full" | "duplicate" }
  | Busy;

/** The only place that creates bookings: it guarantees that a slot is never overfilled. */
export async function createBooking(input: NewBooking): Promise<BookingResult> {
  const { calendarId, clientId, startsAt } = input;
  return withCalendarLock<BookingResult>(calendarId, async (tx) => {
    // Read after the lock, so a schedule saved a moment ago already applies.
    const schedule = await tx.calendar.findUnique({
      where: { id: calendarId },
      select: scheduleSelect,
    });
    const slot = schedule && bookableSlotAt(schedule, startsAt, new Date());
    if (!slot || startsAt.getUTCFullYear() > LAST_YEAR) return { ok: false, code: "unavailable" };

    const active = await tx.booking.findMany({
      where: { calendarId, startsAt, status: "ACTIVE" },
      select: { clientId: true },
    });
    if (active.some((booking) => booking.clientId === clientId)) {
      return { ok: false, code: "duplicate" };
    }
    if (active.length >= slot.capacity) return { ok: false, code: "full" };

    const { id } = await tx.booking.create({ data: input, select: { id: true } });
    return { ok: true, bookingId: id };
  });
}

/** The client's own booking with what the client may know about the calendar. */
export async function getClientBooking(bookingId: string, clientId: string) {
  const booking = await db.booking.findFirst({
    where: { id: bookingId, clientId },
    select: {
      startsAt: true,
      status: true,
      calendar: {
        select: {
          ...scheduleSelect,
          businessName: true,
          owner: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!booking) return null;
  const { businessName, owner, ...schedule } = booking.calendar;
  const name = businessName ?? `${owner.firstName} ${owner.lastName}`;
  return { ...booking, calendar: { ...schedule, name } };
}

// No lock: cancelling only frees a place, and the condition makes it happen once.
async function cancel(where: Prisma.BookingWhereInput, cancelledBy: "CLIENT" | "OWNER") {
  const { count } = await db.booking.updateMany({
    where: { ...where, status: "ACTIVE", startsAt: { gt: new Date() } },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelledBy },
  });
  return count === 1;
}

/** False when the booking is not theirs, has started or is already cancelled. */
export const cancelByClient = (bookingId: string, clientId: string) =>
  cancel({ id: bookingId, clientId }, "CLIENT");

/** False when the booking is in another calendar, has started or is already cancelled. */
export const cancelByOwner = (bookingId: string, calendarId: string) =>
  cancel({ id: bookingId, calendarId }, "OWNER");
