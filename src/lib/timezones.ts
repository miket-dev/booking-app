// City name and its form after "Время": "по Москве".
const cities: Record<string, [name: string, by: string]> = {
  "Europe/Kaliningrad": ["Калининград", "по Калининграду"],
  "Europe/Moscow": ["Москва", "по Москве"],
  "Europe/Samara": ["Самара", "по Самаре"],
  "Asia/Yekaterinburg": ["Екатеринбург", "по Екатеринбургу"],
  "Asia/Novosibirsk": ["Новосибирск", "по Новосибирску"],
  "Asia/Irkutsk": ["Иркутск", "по Иркутску"],
  "Asia/Vladivostok": ["Владивосток", "по Владивостоку"],
  "Asia/Tbilisi": ["Тбилиси", "по Тбилиси"],
  "Europe/Madrid": ["Мадрид", "по Мадриду"],
};

function getOffset(timezone: string, at: Date) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    timeZoneName: "shortOffset",
  }).formatToParts(at);
  return parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT";
}

/** "Время по Москве (GMT+3)". The offset depends on the date because of clock changes. */
export function formatTimezone(timezone: string, at: Date): string {
  const by = cities[timezone]?.[1] ?? `в поясе ${timezone}`;
  return `Время ${by} (${getOffset(timezone, at)})`;
}

/** Choices for the schedule form; the current timezone is always among them. */
export function getTimezoneOptions(current: string, now: Date) {
  const known = Object.keys(cities);
  const values = known.includes(current) ? known : [current, ...known];
  return values.map((value) => ({
    value,
    label: `${cities[value]?.[0] ?? value} (${getOffset(value, now)})`,
  }));
}
