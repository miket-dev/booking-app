import { expect, test } from "vitest";
import { formatPhone, normalizePhone } from "@/lib/phone";

test.each([
  "+79000000001",
  "+7 900 000-00-01",
  "8 (900) 000-00-01",
  "7 900 000 00 01",
  "9000000001",
  "  +7 900 000 00 01 ",
  "\u202A+7 900 000-00-01\u202C",
])("%j is the same Russian number", (input) => {
  expect(normalizePhone(input)).toBe("+79000000001");
});

test("a foreign number needs a plus sign", () => {
  expect(normalizePhone("+34 600 000 000")).toBe("+34600000000");
  expect(normalizePhone("34 600 000 000")).toBeNull();
});

test.each(["", " ", "+", "abc", "+7 900 000-0", "+7 900 000-00-011", "звоните +79000000001"])(
  "%j is rejected",
  (input) => {
    expect(normalizePhone(input)).toBeNull();
  },
);

test("formats numbers for display", () => {
  expect(formatPhone("+79000000001")).toBe("+7 900 000-00-01");
  expect(formatPhone("+34600000000")).toBe("+34 600 00 00 00");
});
