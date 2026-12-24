import { expect, test } from "vitest";
import { addDays, formatLongDay, formatShortWeekday } from "@/lib/dates";

test("addDays crosses months, years and leap days", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
});

test("formats a date in Russian", () => {
  expect(formatLongDay("2026-12-25")).toBe("пятница, 25 декабря");
  expect(formatShortWeekday("2026-12-25")).toBe("пт");
});
