import { db } from "@/lib/db";
import { addDays } from "@/lib/dates";
import { getCalendarName } from "@/lib/labels";
import { generateSlots, type Schedule } from "@/lib/slots";
import { scheduleSelect } from "./schedule";

const SEARCH_STEP_DAYS = 28;
const SEARCH_STEPS = 13;

/** What anyone with the link may see; no owner's phone and no webhook secret. */
export async function getPublicCalendar(slug: string) {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const calendar = await db.calendar.findUnique({
    where: { slug },
    select: {
      ...scheduleSelect,
      id: true,
      businessName: true,
      owner: { select: { firstName: true, lastName: true } },
    },
  });
  if (!calendar) return null;
  const { id, businessName, owner, ...schedule } = calendar;
  return { id, name: getCalendarName({ businessName, owner }), schedule };
}

export type PublicSlot = {
  // ISO instant, sent back when booking.
  startsAt: string;
  date: string;
  startMinute: number;
  capacity: number;
  left: number;
  // The viewer already has a booking here.
  mine: boolean;
};

/** Bookable slots for `days` dates starting with `from`, with free places. */
export async function getAvailability(
  calendarId: string,
  schedule: Schedule,
  viewerId: string | null,
  now: Date,
  from: string,
  days: number,
): Promise<PublicSlot[]> {
  const slots = generateSlots(schedule, now, from, days);
  if (slots.length === 0) return [];

  const bookings = await db.booking.findMany({
    where: {
      calendarId,
      status: "ACTIVE",
      startsAt: { gte: slots[0].startsAt, lte: slots[slots.length - 1].startsAt },
    },
    select: { startsAt: true, clientId: true },
  });
  const taken = new Map<number, number>();
  const mine = new Set<number>();
  for (const { startsAt, clientId } of bookings) {
    const time = startsAt.getTime();
    taken.set(time, (taken.get(time) ?? 0) + 1);
    if (clientId === viewerId) mine.add(time);
  }

  return slots.map(({ startsAt, date, startMinute, capacity }) => ({
    startsAt: startsAt.toISOString(),
    date,
    startMinute,
    capacity,
    // An overfilled slot must not hide free places of the same day.
    left: Math.max(0, capacity - (taken.get(startsAt.getTime()) ?? 0)),
    mine: mine.has(startsAt.getTime()),
  }));
}

/** The first date with a free place for this viewer, up to a year ahead. */
export async function findFreeDay(
  calendarId: string,
  schedule: Schedule,
  viewerId: string | null,
  now: Date,
  from: string,
): Promise<string | null> {
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const start = addDays(from, step * SEARCH_STEP_DAYS);
    const slots = await getAvailability(calendarId, schedule, viewerId, now, start, SEARCH_STEP_DAYS);
    const free = slots.find((slot) => slot.left > 0 && !slot.mine);
    if (free) return free.date;
  }
  return null;
}
