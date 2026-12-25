// Dates here are plain calendar dates (YYYY-MM-DD), so UTC keeps them unchanged.
const longDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const shortWeekday = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short" });

const dayMonth = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" });

export function addDays(date: string, days: number): string {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export const formatLongDay = (date: string) => longDay.format(new Date(date));

export const formatShortWeekday = (date: string) => shortWeekday.format(new Date(date));

/** "26 декабря", or "3 января 2027" when the year is not the current one. */
export function formatDayMonth(date: string, now = new Date()) {
  const text = dayMonth.format(new Date(date));
  const year = date.slice(0, 4);
  return year === String(now.getUTCFullYear()) ? text : `${text} ${year}`;
}

/** Minutes from midnight as HH:MM; 1440 is "24:00". */
export const formatTime = (minute: number) =>
  [Math.floor(minute / 60), minute % 60].map((part) => String(part).padStart(2, "0")).join(":");
