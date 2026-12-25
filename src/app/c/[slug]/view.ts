import { addDays, formatMonth } from "@/lib/dates";
import type { PublicSlot } from "@/server/public-calendar";

// Later years have five digits, which date strings here cannot hold.
const LAST_DATE = "9998-11-30";

const isoWeekday = (date: string) => new Date(date).getUTCDay() || 7;

export const startOfWeek = (date: string) => addDays(date, 1 - isoWeekday(date));

export const startOfMonth = (date: string) => `${date.slice(0, 7)}-01`;

/** First day of the month `count` months away. */
export function addMonths(date: string, count: number) {
  const month = new Date(startOfMonth(date));
  month.setUTCMonth(month.getUTCMonth() + count);
  return month.toISOString().slice(0, 10);
}

/** Full weeks, Monday to Sunday, that cover the month of this date. */
export function getMonthGrid(date: string) {
  const from = startOfWeek(startOfMonth(date));
  const last = addDays(addMonths(date, 1), -1);
  const to = addDays(startOfWeek(last), 6);
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return { from, to, days };
}

/** A day or a whole month (YYYY-MM) from the address, or null when it is wrong or in the past. */
export function parseDateParam(value: unknown, today: string): string | null {
  if (typeof value !== "string") return null;
  if (/^\d{4}-\d{2}$/.test(value)) {
    return value === today.slice(0, 7) || parseDateParam(`${value}-01`, today) ? value : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value);
  // 31 February is either invalid or moves to March.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return value >= today && value <= LAST_DATE ? value : null;
}

export const isMonth = (requested: string) => requested.length === 7;

/** The first date to look at for a value from parseDateParam. */
export function toAnchor(requested: string, today: string) {
  if (!isMonth(requested)) return requested;
  return today.startsWith(requested) ? today : `${requested}-01`;
}

/** "Декабрь 2026", or "Декабрь 2026 – январь 2027" for a week in two months. */
export function formatWeekMonths(monday: string) {
  const sunday = addDays(monday, 6);
  const [first, last] = [formatMonth(monday), formatMonth(sunday)];
  return first === last ? first : `${first} – ${last}`;
}

export type Day = { slots: PublicSlot[]; freeShare: number | null };

export function groupByDay(slots: PublicSlot[]): Map<string, Day> {
  const days = new Map<string, Day>();
  for (const slot of slots) {
    const day = days.get(slot.date);
    if (day) day.slots.push(slot);
    else days.set(slot.date, { slots: [slot], freeShare: null });
  }
  for (const day of days.values()) {
    // A slot the viewer has already booked is of no use to them, even with free places.
    const left = day.slots.reduce((total, slot) => total + (slot.mine ? 0 : slot.left), 0);
    day.freeShare = left / day.slots.reduce((total, slot) => total + slot.capacity, 0);
  }
  return days;
}

const isFree = (day: Day | undefined) => !!day?.freeShare;

/** The first free day from `date` to the end of its month or week, or `date` itself. */
export function pickInitialDay(days: Map<string, Day>, date: string, wholeMonth: boolean) {
  const month = date.slice(0, 7);
  const last = wholeMonth ? `${month}-31` : addDays(startOfWeek(date), 6);
  const free = [...days].find(
    ([key, day]) => key >= date && key <= last && key.startsWith(month) && isFree(day),
  );
  return free?.[0] ?? date;
}

/** The next free day after `date`; `later` is the first one after the loaded days. */
export function findNearestFreeDay(days: Map<string, Day>, date: string, later: string | null) {
  const free = [...days].filter(([, day]) => isFree(day)).map(([key]) => key);
  return free.find((key) => key > date) ?? later ?? free[0] ?? null;
}
