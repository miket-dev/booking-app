import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { SLOT_MS, slotAt, toLocal } from "@/lib/slots";
import { scheduleSelect } from "./schedule";

const select = {
  id: true,
  startsAt: true,
  firstName: true,
  lastName: true,
  cancelledAt: true,
  client: { select: { phone: true } },
} satisfies Prisma.BookingSelect;

type Row = Prisma.BookingGetPayload<{ select: typeof select }>;

const toView = ({ id, startsAt, firstName, lastName, cancelledAt, client }: Row) => ({
  id,
  startsAt,
  cancelledAt,
  name: `${firstName} ${lastName}`,
  phone: client.phone,
});

export type OwnerBooking = ReturnType<typeof toView>;

export type OwnerSlot = {
  startsAt: Date;
  startMinute: number;
  // Null when the slot is no longer in the schedule.
  capacity: number | null;
  started: boolean;
  bookings: OwnerBooking[];
};

export type OwnerDay = { date: string; slots: OwnerSlot[] };

/** Slots with active bookings by day, starting with the hour that is going on now. */
export async function getOwnerDays(calendarId: string, now: Date) {
  const [schedule, bookings] = await Promise.all([
    db.calendar.findUniqueOrThrow({ where: { id: calendarId }, select: scheduleSelect }),
    db.booking.findMany({
      where: {
        calendarId,
        status: "ACTIVE",
        startsAt: { gt: new Date(now.getTime() - SLOT_MS) },
      },
      orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
      select,
    }),
  ]);

  const days: OwnerDay[] = [];
  for (const row of bookings) {
    const { startsAt } = row;
    const { date, minute } = toLocal(startsAt, schedule.timezone);
    let day = days.at(-1);
    if (day?.date !== date) days.push((day = { date, slots: [] }));
    let slot = day.slots.at(-1);
    if (slot?.startsAt.getTime() !== startsAt.getTime()) {
      slot = {
        startsAt,
        startMinute: minute,
        capacity: slotAt(schedule, startsAt)?.capacity ?? null,
        started: startsAt <= now,
        bookings: [],
      };
      day.slots.push(slot);
    }
    slot.bookings.push(toView(row));
  }
  return days;
}

/** Places freed by clients before the start, the latest first. */
export async function getClientCancellations(calendarId: string, now: Date) {
  const cancelled = await db.booking.findMany({
    where: { calendarId, status: "CANCELLED", startsAt: { gt: now } },
    orderBy: { cancelledAt: "desc" },
    select: { ...select, clientId: true, cancelledBy: true },
  });
  if (cancelled.length === 0) return [];

  const active = await db.booking.findMany({
    where: { calendarId, status: "ACTIVE", startsAt: { gt: now } },
    select: { clientId: true, startsAt: true },
  });
  const keyOf = (row: { clientId: string; startsAt: Date }) =>
    `${row.clientId} ${row.startsAt.getTime()}`;
  // Only the last event for a person and time counts, whoever cancelled or booked again.
  const seen = new Set(active.map(keyOf));
  return cancelled
    .filter((row) => !seen.has(keyOf(row)) && seen.add(keyOf(row)))
    .filter((row) => row.cancelledBy === "CLIENT")
    .map(toView);
}

export const PAST_PER_PAGE = 50;

/** Finished bookings, the latest first, up to the given page. */
export async function getOwnerPast(calendarId: string, now: Date, pages: number) {
  const lastEnded = new Date(now.getTime() - SLOT_MS);
  const where = { calendarId, status: "ACTIVE", startsAt: { lte: lastEnded } } as const;
  const total = await db.booking.count({ where });
  // The page number comes from the address, so it may be anything.
  const shown = Math.min(pages * PAST_PER_PAGE, total);
  const rows = await db.booking.findMany({
    where,
    orderBy: [{ startsAt: "desc" }, { id: "asc" }],
    take: shown + 1,
    select,
  });
  const bookings = rows.slice(0, shown).map(toView);
  return { total, bookings, nextId: rows[shown]?.id ?? null };
}
