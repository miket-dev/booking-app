import { afterEach, describe, expect, test } from "vitest";
import { bookableSlotAt, generateSlots, localDate, slotAt, type Schedule } from "@/lib/slots";

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

function createSchedule(overrides: Partial<Schedule> = {}): Schedule {
  return {
    timezone: "Europe/Moscow",
    capacity: 1,
    workingDays: ALL_DAYS.map((weekday) => ({ weekday, startMinute: 600, endMinute: 780 })),
    slotCapacities: [],
    ...overrides,
  };
}

const allDay = (timezone: string) =>
  createSchedule({
    timezone,
    workingDays: ALL_DAYS.map((weekday) => ({ weekday, startMinute: 0, endMinute: 1440 })),
  });

const minutesOn = (schedule: Schedule, now: Date, date: string) =>
  generateSlots(schedule, now, date, 1).map((slot) => slot.startMinute);

// Thursday, 13:00 in Moscow.
const NOW = new Date("2026-12-24T10:00:00Z");

describe("working hours", () => {
  test("the last slot starts an hour before closing", () => {
    expect(minutesOn(createSchedule(), NOW, "2026-12-25")).toEqual([600, 660, 720]);
  });

  test("a day can last until midnight", () => {
    const minutes = minutesOn(allDay("Europe/Moscow"), NOW, "2026-12-25");
    expect(minutes).toHaveLength(24);
    expect(minutes.at(-1)).toBe(1380);
  });

  test("a day off has no slots", () => {
    const schedule = createSchedule({
      workingDays: [{ weekday: 5, startMinute: 600, endMinute: 660 }],
    });
    expect(generateSlots(schedule, NOW, "2026-12-24", 30).map((slot) => slot.date)).toEqual([
      "2026-12-25",
      "2027-01-01",
      "2027-01-08",
      "2027-01-15",
      "2027-01-22",
    ]);
  });

  test("an instant that is not a slot start is rejected", () => {
    const schedule = createSchedule();
    expect(slotAt(schedule, new Date("2026-12-25T07:00:00Z"))).not.toBeNull();
    expect(slotAt(schedule, new Date("2026-12-25T07:15:00Z"))).toBeNull();
    expect(slotAt(schedule, new Date("2026-12-25T07:00:01Z"))).toBeNull();
    expect(slotAt(schedule, new Date("2026-12-25T06:00:00Z"))).toBeNull();
    expect(slotAt(schedule, new Date("2026-12-25T10:00:00Z"))).toBeNull();
    expect(slotAt(schedule, new Date(NaN))).toBeNull();
  });
});

test("a slot capacity applies only to its own weekday and hour", () => {
  const schedule = createSchedule({
    capacity: 8,
    slotCapacities: [{ weekday: 5, startMinute: 660, capacity: 1 }],
  });
  const capacities = (date: string) =>
    generateSlots(schedule, NOW, date, 1).map((slot) => slot.capacity);
  expect(capacities("2026-12-25")).toEqual([8, 1, 8]);
  expect(capacities("2026-12-26")).toEqual([8, 8, 8]);
  expect(capacities("2027-01-01")).toEqual([8, 1, 8]);
});

describe("current time and dates", () => {
  test("a slot that has started is not bookable", () => {
    const schedule = allDay("Europe/Moscow");
    expect(minutesOn(schedule, NOW, "2026-12-24")[0]).toBe(840);
    expect(bookableSlotAt(schedule, NOW, NOW)).toBeNull();
    expect(slotAt(schedule, NOW)).not.toBeNull();

    const justBefore = new Date(NOW.getTime() - 1);
    expect(minutesOn(schedule, justBefore, "2026-12-24")[0]).toBe(780);
    expect(bookableSlotAt(schedule, NOW, justBefore)).not.toBeNull();
  });

  test("returns only the requested dates", () => {
    const slots = generateSlots(allDay("Europe/Moscow"), NOW, "2027-02-01", 28);
    expect(slots).toHaveLength(28 * 24);
    expect(slots[0]).toMatchObject({ date: "2027-02-01", startMinute: 0 });
    expect(slots.at(-1)).toMatchObject({ date: "2027-02-28", startMinute: 1380 });
  });

  test("past dates are empty", () => {
    expect(generateSlots(allDay("Europe/Moscow"), NOW, "2026-12-01", 23)).toEqual([]);
  });

  test("the schedule has no end date", () => {
    const schedule = createSchedule();
    expect(minutesOn(schedule, NOW, "2036-12-24")).toEqual([600, 660, 720]);
    expect(bookableSlotAt(schedule, new Date("2036-12-24T07:00:00Z"), NOW)).not.toBeNull();
  });

  test.each(["Pacific/Kiritimati", "Pacific/Pago_Pago"])("%s gets a complete day", (timezone) => {
    expect(minutesOn(allDay(timezone), NOW, "2026-12-27")).toHaveLength(24);
  });
});

test("localDate follows the given timezone around midnight", () => {
  const instant = new Date("2026-12-24T21:30:00Z");
  expect(localDate(instant, "Europe/Moscow")).toBe("2026-12-25");
  expect(localDate(instant, "UTC")).toBe("2026-12-24");
  expect(localDate(new Date("2026-12-24T03:00:00Z"), "America/New_York")).toBe("2026-12-23");
});

describe("clock changes", () => {
  test("the skipped hour has no slot", () => {
    const now = new Date("2027-03-20T10:00:00Z");
    const minutes = minutesOn(allDay("Europe/Madrid"), now, "2027-03-28");
    expect(minutes).toHaveLength(23);
    expect(minutes).not.toContain(120);
  });

  test("the repeated hour is a single slot at its first occurrence", () => {
    const schedule = allDay("Europe/Madrid");
    const now = new Date("2026-10-20T10:00:00Z");
    expect(minutesOn(schedule, now, "2026-10-25")).toEqual(
      Array.from({ length: 24 }, (_, hour) => hour * 60),
    );
    expect(slotAt(schedule, new Date("2026-10-25T00:00:00Z"))?.startMinute).toBe(120);
    expect(slotAt(schedule, new Date("2026-10-25T01:00:00Z"))).toBeNull();
  });
});

test.each([
  ["Asia/Kolkata", "2026-12-25T04:30:00.000Z"],
  ["Asia/Kathmandu", "2026-12-25T04:15:00.000Z"],
])("%s is not aligned to UTC hours", (timezone, expected) => {
  const [slot] = generateSlots(createSchedule({ timezone }), NOW, "2026-12-25", 1);
  expect(slot?.startsAt.toISOString()).toBe(expected);
});

test("every generated slot passes the check used when booking", () => {
  const schedule = createSchedule({
    timezone: "Europe/Madrid",
    capacity: 5,
    slotCapacities: [{ weekday: 7, startMinute: 600, capacity: 2 }],
  });
  const slots = generateSlots(schedule, NOW, "2027-03-01", 31);
  expect(slots.length).toBeGreaterThan(80);
  for (const slot of slots) expect(bookableSlotAt(schedule, slot.startsAt, NOW)).toEqual(slot);
});

describe("server timezone", () => {
  const original = process.env.TZ;
  afterEach(() => {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  });

  test("does not affect the result", () => {
    const now = new Date("2026-10-20T10:00:00Z");
    // One working day, so a weekday taken from the server timezone changes the result.
    const mondays = createSchedule({
      timezone: "Europe/Madrid",
      workingDays: [{ weekday: 1, startMinute: 0, endMinute: 1440 }],
    });
    const zones = ["UTC", "Asia/Tokyo", "Europe/Madrid", "America/New_York"];
    const results = zones.map((timezone) => {
      process.env.TZ = timezone;
      const offset = new Date(0).getTimezoneOffset();
      const everyDay = generateSlots(allDay("Europe/Madrid"), now, "2026-10-20", 10);
      return { offset, slots: [everyDay, generateSlots(mondays, now, "2026-10-20", 10)] };
    });
    // Guards the test itself: the server timezone must really have changed.
    expect(results.map((result) => result.offset)).toEqual([0, -540, -60, 300]);
    expect(new Set(results[0].slots[1].map((slot) => slot.date))).toEqual(new Set(["2026-10-26"]));
    for (const result of results) expect(result.slots).toEqual(results[0].slots);
  });
});
