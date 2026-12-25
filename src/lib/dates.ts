import { toLocal } from "./slots";

// Dates here are plain calendar dates (YYYY-MM-DD), so UTC keeps them unchanged.
const longWeekday = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "long" });
const shortWeekday = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short" });

const dayMonth = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", day: "numeric", month: "long" });

export function addDays(date: string, days: number): string {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

/** "суббота, 26 декабря", with the year when it is not the current one. */
export const formatLongDay = (date: string, now = new Date()) =>
  `${longWeekday.format(new Date(date))}, ${formatDayMonth(date, now)}`;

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

/** "26 декабря, 12:00" in the timezone of the calendar. */
export function formatMoment(time: Date, timezone: string) {
  const { date, minute } = toLocal(time, timezone);
  return `${formatDayMonth(date)}, ${formatTime(minute)}`;
}

const months = [
  "январь", "февраль", "март", "апрель", "май", "июнь",
  "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь",
];

/** "декабрь 2026" for any date of that month. */
export const formatMonth = (date: string) =>
  `${months[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
