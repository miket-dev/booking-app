import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { toLocal } from "@/lib/slots";

const HISTORY_LIMIT = 50;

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

function toView({ calendar, ...booking }: Prisma.BookingGetPayload<{ select: typeof select }>) {
  const { slug, timezone, businessName, owner } = calendar;
  const { date, minute } = toLocal(booking.startsAt, timezone);
  const name = businessName ?? `${owner.firstName} ${owner.lastName}`;
  return { ...booking, date, startMinute: minute, timezone, slug, name };
}

export type ClientBooking = ReturnType<typeof toView>;

/** All bookings of one person in every calendar. A started booking is a past one. */
export async function getClientBookings(clientId: string, now: Date) {
  const [upcoming, past, cancelled] = await Promise.all([
    db.booking.findMany({
      where: { clientId, status: "ACTIVE", startsAt: { gt: now } },
      orderBy: { startsAt: "asc" },
      select,
    }),
    db.booking.findMany({
      where: { clientId, status: "ACTIVE", startsAt: { lte: now } },
      orderBy: { startsAt: "desc" },
      take: HISTORY_LIMIT,
      select,
    }),
    db.booking.findMany({
      where: { clientId, status: "CANCELLED" },
      orderBy: { startsAt: "desc" },
      take: HISTORY_LIMIT,
      select,
    }),
  ]);
  return {
    upcoming: upcoming.map(toView),
    past: past.map(toView),
    cancelled: cancelled.map(toView),
  };
}
