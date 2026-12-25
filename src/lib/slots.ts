const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
// Some time zones are shifted by 30 or 45 minutes from UTC.
const STEP_MS = 15 * MINUTE_MS;

const SLOT_MINUTES = 60;
export const SLOT_MS = SLOT_MINUTES * MINUTE_MS;

export type Schedule = {
  timezone: string;
  capacity: number;
  workingDays: { weekday: number; startMinute: number; endMinute: number }[];
  slotCapacities: { weekday: number; startMinute: number; capacity: number }[];
};

export type Slot = {
  startsAt: Date;
  // Calendar date and minutes from midnight in the calendar timezone.
  date: string;
  startMinute: number;
  capacity: number;
};

const formatters = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timezone: string) {
  let formatter = formatters.get(timezone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    formatters.set(timezone, formatter);
  }
  return formatter;
}

/** Calendar date (YYYY-MM-DD) and minutes from midnight at this instant in the timezone. */
export function toLocal(time: Date | number, timezone: string) {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  for (const { type, value } of getFormatter(timezone).formatToParts(time)) parts[type] = value;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export const localDate = (instant: Date, timezone: string) =>
  toLocal(instant, timezone).date;

// ISO weekday: 1 is Monday, 7 is Sunday.
function weekdayOf(date: string) {
  const day = new Date(date).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Returns the slot starting at this instant, regardless of the current time. */
export function slotAt(schedule: Schedule, startsAt: Date): Slot | null {
  const time = startsAt.getTime();
  // Also rejects an invalid date, because NaN never equals zero.
  if (time % STEP_MS !== 0) return null;

  const { date, minute } = toLocal(time, schedule.timezone);
  const weekday = weekdayOf(date);
  const day = schedule.workingDays.find((item) => item.weekday === weekday);
  if (!day || minute < day.startMinute || minute + SLOT_MINUTES > day.endMinute) return null;
  if ((minute - day.startMinute) % SLOT_MINUTES !== 0) return null;

  // When clocks go back an hour repeats; only its first occurrence is a slot.
  const hourAgo = toLocal(time - HOUR_MS, schedule.timezone);
  if (hourAgo.date === date && hourAgo.minute === minute) return null;

  const own = schedule.slotCapacities.find(
    (item) => item.weekday === weekday && item.startMinute === minute,
  );
  return { startsAt, date, startMinute: minute, capacity: own?.capacity ?? schedule.capacity };
}

/** Same as slotAt, but only for a slot that has not started yet. */
export function bookableSlotAt(schedule: Schedule, startsAt: Date, now: Date): Slot | null {
  return startsAt > now ? slotAt(schedule, startsAt) : null;
}

// Bookable slots for `days` calendar dates starting with `from` (YYYY-MM-DD).
// A schedule never ends, so callers must keep `days` small.
export function generateSlots(schedule: Schedule, now: Date, from: string, days: number): Slot[] {
  const fromTime = Date.parse(from);
  const endTime = fromTime + days * DAY_MS;
  const endDate = new Date(endTime).toISOString().slice(0, 10);
  const slots: Slot[] = [];

  // A spare day on each side covers every UTC offset; the date check cuts the rest.
  const nextStep = (Math.floor(now.getTime() / STEP_MS) + 1) * STEP_MS;
  let time = Math.max(fromTime - DAY_MS, nextStep);
  for (; time < endTime + DAY_MS; time += STEP_MS) {
    const slot = slotAt(schedule, new Date(time));
    if (slot && slot.date >= from && slot.date < endDate) slots.push(slot);
  }
  return slots;
}
