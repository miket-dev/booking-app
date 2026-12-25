import type { Schedule } from "@/lib/slots";
import { formatTime } from "@/lib/dates";

export const MIN_GROUP = 2;
export const MAX_GROUP = 50;

// Whole hours: 10 means 10:00, 24 is the end of the day.
export type DayDraft = {
  on: boolean;
  from: number;
  to: number;
  // Places for hours that differ from the usual format.
  own: Record<number, number>;
};

export type Draft = {
  days: DayDraft[];
  group: boolean;
  // Kept while the usual format is individual, so switching back restores it.
  groupSize: number;
  timezone: string;
  // The day whose hours or formats changed last: the source for "apply to working days".
  lastDay: number;
};

const range = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, index) => from + index);

export const hoursOf = (day: DayDraft) => range(day.from, day.to);

export const usualCapacity = (draft: Draft) => (draft.group ? draft.groupSize : 1);

export const capacityAt = (draft: Draft, day: number, hour: number) =>
  draft.days[day].own[hour] ?? usualCapacity(draft);

/** A calendar without a schedule starts with a common working week. */
export function toDraft(schedule: Schedule): Draft {
  const isNew = schedule.workingDays.length === 0;
  const days = range(1, 8).map((weekday): DayDraft => {
    const day = schedule.workingDays.find((item) => item.weekday === weekday);
    const own = schedule.slotCapacities
      .filter((item) => item.weekday === weekday)
      .map((item) => [item.startMinute / 60, item.capacity]);
    return {
      on: isNew ? weekday <= 5 : !!day,
      from: day ? day.startMinute / 60 : 10,
      to: day ? day.endMinute / 60 : 19,
      own: Object.fromEntries(own),
    };
  });
  return {
    days,
    group: schedule.capacity > 1,
    groupSize: schedule.capacity > 1 ? schedule.capacity : 8,
    timezone: schedule.timezone,
    lastDay: Math.max(0, days.findIndex((day) => day.on)),
  };
}

export function toSchedule(draft: Draft): Schedule {
  const working = draft.days.flatMap((day, index) => (day.on ? [{ day, weekday: index + 1 }] : []));
  return {
    timezone: draft.timezone,
    capacity: usualCapacity(draft),
    workingDays: working.map(({ day, weekday }) => ({
      weekday,
      startMinute: day.from * 60,
      endMinute: day.to * 60,
    })),
    slotCapacities: working.flatMap(({ day, weekday }) =>
      hoursOf(day)
        .filter((hour) => day.own[hour] !== undefined)
        .map((hour) => ({ weekday, startMinute: hour * 60, capacity: day.own[hour] })),
    ),
  };
}

export function changeDay(draft: Draft, index: number, change: Partial<DayDraft>): Draft {
  const days = draft.days.map((day, position) => {
    if (position !== index) return day;
    const next = { ...day, ...change };
    // A later start pushes the end, so the interval is never empty.
    return { ...next, to: Math.max(next.to, next.from + 1) };
  });
  // A day that was only switched on has nothing worth copying yet.
  return { ...draft, days, lastDay: change.on === undefined ? index : draft.lastDay };
}

/** Sets places for the hours; the usual number removes their own setting. */
export function setCapacity(draft: Draft, index: number, hours: number[], capacity: number): Draft {
  const own = { ...draft.days[index].own };
  for (const hour of hours) {
    if (capacity === usualCapacity(draft)) delete own[hour];
    else own[hour] = capacity;
  }
  return changeDay(draft, index, { own });
}

/** The last changed day, or the first working one if that day is off. */
export function getSourceDay(draft: Draft): number {
  if (draft.days[draft.lastDay].on) return draft.lastDay;
  const working = draft.days.findIndex((day) => day.on);
  return working === -1 ? draft.lastDay : working;
}

/** Days off stay off, so nobody opens a weekend by accident. */
export function applyToWorkingDays(draft: Draft): Draft {
  const source = draft.days[getSourceDay(draft)];
  return { ...draft, days: draft.days.map((day) => (day.on ? { ...source } : day)) };
}

/** Joins neighbouring hours: "12:00–14:00, 16:00–17:00". */
export function formatHours(hours: number[]): string {
  const spans: [number, number][] = [];
  for (const hour of hours) {
    const last = spans.at(-1);
    if (last && last[1] === hour) last[1] = hour + 1;
    else spans.push([hour, hour + 1]);
  }
  return spans.map(([from, to]) => `${formatTime(from * 60)}–${formatTime(to * 60)}`).join(", ");
}

/** "Индивидуально: 12:00–14:00. Группа до 5: 18:00–19:00", or an empty string. */
export function describeOwnHours(draft: Draft, index: number): string {
  const groups = new Map<number, number[]>();
  for (const hour of hoursOf(draft.days[index])) {
    const capacity = capacityAt(draft, index, hour);
    if (capacity === usualCapacity(draft)) continue;
    groups.set(capacity, [...(groups.get(capacity) ?? []), hour]);
  }
  return [...groups]
    .sort(([first], [second]) => first - second)
    .map(([capacity, hours]) => {
      const format = capacity > 1 ? `Группа до ${capacity}` : "Индивидуально";
      return `${format}: ${formatHours(hours)}`;
    })
    .join(". ");
}
