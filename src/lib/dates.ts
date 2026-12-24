// Dates here are plain calendar dates (YYYY-MM-DD), so UTC keeps them unchanged.
const longDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const shortWeekday = new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC", weekday: "short" });

export function addDays(date: string, days: number): string {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export const formatLongDay = (date: string) => longDay.format(new Date(date));

export const formatShortWeekday = (date: string) => shortWeekday.format(new Date(date));
