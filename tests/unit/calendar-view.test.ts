import { describe, expect, test } from "vitest";
import {
  addMonths,
  findNearestFreeDay,
  formatWeekMonths,
  getMonthGrid,
  groupByDay,
  parseDateParam,
  pickInitialDay,
  toAnchor,
} from "@/app/c/[slug]/view";
import { describeFormats, getFormats } from "@/lib/labels";
import type { PublicSlot } from "@/server/public-calendar";

const slot = (date: string, left: number, capacity = 2): PublicSlot => ({
  startsAt: `${date}T09:00:00.000Z`,
  date,
  startMinute: 720,
  capacity,
  left,
  mine: false,
});

test.each([
  ["2026-12-25", "2026-11-30", "2027-01-03", 35],
  ["2027-02-01", "2027-02-01", "2027-02-28", 28],
  ["2026-08-31", "2026-07-27", "2026-09-06", 42],
])("the grid of %s is full weeks", (date, from, to, days) => {
  expect(getMonthGrid(date)).toEqual({ from, to, days });
});

test("months are counted from any day", () => {
  expect(addMonths("2027-01-31", 1)).toBe("2027-02-01");
  expect(addMonths("2027-01-15", -1)).toBe("2026-12-01");
  expect(formatWeekMonths("2026-12-21")).toBe("декабрь 2026");
  expect(formatWeekMonths("2026-12-28")).toBe("декабрь 2026 – январь 2027");
});

test.each([
  ["2026-12-25", "2026-12-25"],
  ["2030-02-28", "2030-02-28"],
  ["2026-12-24", null],
  ["2030-02-31", null],
  ["2030-13-01", null],
  ["9999-01-01", null],
  ["10000-01-01", null],
  ["2026-12", "2026-12"],
  ["2027-02", "2027-02"],
  ["2026-11", null],
  ["2027-13", null],
  ["2030-1-1", null],
  [["2030-01-01"], null],
  [undefined, null],
])("the date %j from the address gives %j", (value, expected) => {
  expect(parseDateParam(value, "2026-12-25")).toBe(expected);
});

test("a month starts with today or its first day", () => {
  expect(toAnchor("2026-12", "2026-12-25")).toBe("2026-12-25");
  expect(toAnchor("2027-02", "2026-12-25")).toBe("2027-02-01");
  expect(toAnchor("2027-02-10", "2026-12-25")).toBe("2027-02-10");
});

describe("free days", () => {
  const days = groupByDay([
    slot("2026-12-28", 0),
    slot("2026-12-29", 1),
    slot("2026-12-29", 0, 1),
    slot("2027-01-02", 2),
  ]);

  test("the share counts places, not slots", () => {
    expect(days.get("2026-12-28")!.freeShare).toBe(0);
    expect(days.get("2026-12-29")!.freeShare).toBeCloseTo(1 / 3);
    expect(days.has("2026-12-30")).toBe(false);
  });

  test("a slot booked by the viewer is not free for them", () => {
    const own = { ...slot("2026-12-28", 1), mine: true };
    expect(groupByDay([own]).get("2026-12-28")!.freeShare).toBe(0);
    expect(groupByDay([own, slot("2026-12-28", 1)]).get("2026-12-28")!.freeShare).toBe(1 / 4);
  });

  test("the first free day of the month or the week is opened", () => {
    expect(pickInitialDay(days, "2026-12-01", true)).toBe("2026-12-29");
    expect(pickInitialDay(days, "2026-12-01", false)).toBe("2026-12-01");
    expect(pickInitialDay(days, "2026-12-28", false)).toBe("2026-12-29");
    // A free day of the next month is offered, not opened.
    expect(pickInitialDay(days, "2026-12-30", true)).toBe("2026-12-30");
  });

  test("the nearest free day is looked for ahead first", () => {
    expect(findNearestFreeDay(days, "2026-12-28", "2027-02-01")).toBe("2026-12-29");
    expect(findNearestFreeDay(days, "2027-01-03", "2027-02-01")).toBe("2027-02-01");
    expect(findNearestFreeDay(days, "2027-01-03", null)).toBe("2026-12-29");
    expect(findNearestFreeDay(new Map(), "2027-01-03", null)).toBeNull();
  });
});

test("the subtitle follows real slots, not the usual format", () => {
  const day = { weekday: 1, startMinute: 600, endMinute: 660 };
  const base = { timezone: "UTC", capacity: 8, workingDays: [day], slotCapacities: [] };
  expect(describeFormats(getFormats(base))).toBe("Групповые занятия, 60 минут");
  const own = [{ weekday: 1, startMinute: 600, capacity: 1 }];
  expect(getFormats({ ...base, slotCapacities: own })).toEqual({ individual: true, group: false });
  const longer = { ...base, workingDays: [{ ...day, endMinute: 720 }], slotCapacities: own };
  expect(describeFormats(getFormats(longer))).toContain("Индивидуальные и групповые");
});
