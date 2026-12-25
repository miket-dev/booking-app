import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getCalendarName } from "@/lib/labels";
import { SLOT_MS, toLocal } from "@/lib/slots";

const select = {
  id: true,
  startsAt: true,
  cancelledBy: true,
  calendar: {
    select: {
      slug: true,
      timezone: true,
      businessName: true,
      owner: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.BookingSelect;

function toView(
  { calendar, ...booking }: Prisma.BookingGetPayload<{ select: typeof select }>,
  now: Date,
) {
  const { slug, timezone } = calendar;
  const { date, minute } = toLocal(booking.startsAt, timezone);
  const name = getCalendarName(calendar);
  const started = booking.startsAt <= now;
  return { ...booking, started, date, startMinute: minute, timezone, slug, name };
}

export type ClientBooking = ReturnType<typeof toView>;

/** All bookings of one person in every calendar. A booking becomes a past one when it ends. */
export async function getClientBookings(clientId: string, now: Date) {
  const lastEnded = new Date(now.getTime() - SLOT_MS);
  const [upcoming, past, cancelled] = await Promise.all([
    db.booking.findMany({
      where: { clientId, status: "ACTIVE", startsAt: { gt: lastEnded } },
      orderBy: { startsAt: "asc" },
      select,
    }),
    db.booking.findMany({
      where: { clientId, status: "ACTIVE", startsAt: { lte: lastEnded } },
      orderBy: { startsAt: "desc" },
      select,
    }),
    db.booking.findMany({
      where: { clientId, status: "CANCELLED" },
      orderBy: { startsAt: "desc" },
      select,
    }),
  ]);
  const toViews = (bookings: typeof upcoming) => bookings.map((booking) => toView(booking, now));
  return { upcoming: toViews(upcoming), past: toViews(past), cancelled: toViews(cancelled) };
}
