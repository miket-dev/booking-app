import { db } from "@/lib/db";
import { slotAt, toLocal } from "@/lib/slots";
import { scheduleSelect } from "./schedule";

const HOUR_MS = 60 * 60_000;

export type OwnerSlot = {
  startsAt: Date;
  startMinute: number;
  // Null when the slot is no longer in the schedule.
  capacity: number | null;
  started: boolean;
  bookings: { id: string; name: string; phone: string }[];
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
        startsAt: { gt: new Date(now.getTime() - HOUR_MS) },
      },
      orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        startsAt: true,
        firstName: true,
        lastName: true,
        client: { select: { phone: true } },
      },
    }),
  ]);

  const days: OwnerDay[] = [];
  for (const { id, startsAt, firstName, lastName, client } of bookings) {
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
    slot.bookings.push({ id, name: `${firstName} ${lastName}`, phone: client.phone });
  }
  return days;
}
