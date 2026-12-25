import { expect, test } from "vitest";
import { getFieldErrors, registrationSchema } from "@/lib/validation";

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

test.each([undefined, "", "Mars/Base", "+03:00"])("timezone %j becomes Moscow", (timezone) => {
  expect(registrationSchema.parse({ ...valid, timezone }).timezone).toBe("Europe/Moscow");
});
