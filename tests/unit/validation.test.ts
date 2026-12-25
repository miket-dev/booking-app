import { expect, test } from "vitest";
import { getFieldErrors, registrationSchema, scheduleSchema } from "@/lib/validation";

const valid = {
  firstName: " Ольга ",
  lastName: "Ветрова",
  phone: "8 900 000-00-01",
  businessName: " Тихий час ",
  timezone: "Asia/Tbilisi",
};

const errorsOf = (input: object) => {
  const result = registrationSchema.safeParse({ ...valid, ...input });
  return result.success ? {} : getFieldErrors(result.error);
};

test("cleans the values", () => {
  expect(registrationSchema.parse(valid)).toEqual({
    firstName: "Ольга",
    lastName: "Ветрова",
    phone: "+79000000001",
    businessName: "Тихий час",
    timezone: "Asia/Tbilisi",
  });
});

test("the business name is optional", () => {
  expect(registrationSchema.parse({ ...valid, businessName: "  " }).businessName).toBeNull();
  expect(registrationSchema.parse({ ...valid, businessName: undefined }).businessName).toBeNull();
});

test("reports every invalid field in Russian", () => {
  expect(errorsOf({ firstName: "  ", lastName: undefined, phone: "" })).toEqual({
    firstName: "Укажите имя",
    lastName: "Укажите фамилию",
    phone: "Укажите номер: на него придёт код",
  });
  expect(errorsOf({ phone: "+7 900 000-0" }).phone).toMatch("Проверьте номер");
  expect(errorsOf({ firstName: "а".repeat(61), businessName: "а".repeat(81) })).toEqual({
    firstName: "Не длиннее 60 символов",
    businessName: "Не длиннее 80 символов",
  });
});

test("invisible and control characters do not make a name", () => {
  expect(errorsOf({ firstName: "\u200B\u2060" })).toEqual({ firstName: "Укажите имя" });
  expect(registrationSchema.parse({ ...valid, firstName: "О\u0000ля\n" }).firstName).toBe("Оля");
  expect(registrationSchema.parse({ ...valid, businessName: "\u200B" }).businessName).toBeNull();
});

const day = { weekday: 1, startMinute: 600, endMinute: 720 };
const week = { timezone: "Europe/Moscow", capacity: 5, workingDays: [day], slotCapacities: [] };

test("a schedule keeps only own limits that make a difference", () => {
  const own = (weekday: number, startMinute: number, capacity: number) => ({
    weekday,
    startMinute,
    capacity,
  });
  const slotCapacities = [own(1, 600, 1), own(1, 660, 5), own(1, 720, 1), own(2, 600, 1)];
  const result = scheduleSchema.parse({ ...week, slotCapacities, ownerId: "x" });
  expect(result).toEqual({ ...week, slotCapacities: [own(1, 600, 1)] });
  expect(scheduleSchema.safeParse({ ...week, workingDays: [{ ...day, startMinute: 0, endMinute: 1440 }] }).success).toBe(true);
});

test.each([
  ["no working days", { workingDays: [] }],
  ["a repeated day", { workingDays: [day, day] }],
  ["an unknown weekday", { workingDays: [{ ...day, weekday: 8 }] }],
  ["half an hour", { workingDays: [{ ...day, startMinute: 630 }] }],
  ["an empty interval", { workingDays: [{ ...day, endMinute: 600 }] }],
  ["an end after midnight", { workingDays: [{ ...day, endMinute: 1500 }] }],
  ["no places", { capacity: 0 }],
  ["too many places", { capacity: 51 }],
  ["part of a place", { capacity: 1.5 }],
  ["not a number", { capacity: "5" }],
  ["an unknown timezone", { timezone: "Mars/Base" }],
  ["too many places in a slot", { slotCapacities: [{ weekday: 1, startMinute: 600, capacity: 51 }] }],
  [
    "a slot set twice",
    { slotCapacities: [1, 2].map((capacity) => ({ weekday: 1, startMinute: 600, capacity })) },
  ],
])("a schedule is rejected: %s", (_name, change) => {
  expect(scheduleSchema.safeParse({ ...week, ...change }).success).toBe(false);
});

test.each([undefined, "", "Mars/Base", "+03:00"])("timezone %j becomes Moscow", (timezone) => {
  expect(registrationSchema.parse({ ...valid, timezone }).timezone).toBe("Europe/Moscow");
});
