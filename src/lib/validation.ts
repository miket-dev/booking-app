import { z } from "zod";
import { normalizePhone } from "./phone";
import type { Schedule } from "./slots";

const DEFAULT_TIMEZONE = "Europe/Moscow";
const NO_WORKING_DAYS = "Включите хотя бы один рабочий день";

function parseTimezone(value: string | undefined) {
  try {
    // Offsets such as "+03:00" are valid for Intl but know nothing about clock changes.
    if (!value || !/^[A-Za-z]/.test(value)) return null;
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

// PostgreSQL rejects the NUL character, and other control characters are never typed on purpose.
const cleanText = (value: string) => value.replace(/\p{Cc}/gu, "").trim();

// Zero-width characters stay inside a name, but a name of nothing else would look empty.
const hasVisibleText = (value: string) => /[^\p{C}\p{Z}]/u.test(value);

const nameSchema = (message: string) =>
  z
    .string({ error: message })
    .transform(cleanText)
    .pipe(z.string().max(60, "Не длиннее 60 символов").refine(hasVisibleText, message));

export const phoneSchema = z.string({ error: "Укажите номер телефона" }).transform((value, ctx) => {
  const phone = normalizePhone(value);
  if (phone) return phone;
  const message = value.trim()
    ? "Проверьте номер. Для других стран начните с + и кода страны"
    : "Укажите номер: на него придёт код";
  ctx.addIssue({ code: "custom", message });
  return z.NEVER;
});

export const personSchema = z.object({
  firstName: nameSchema("Укажите имя"),
  lastName: nameSchema("Укажите фамилию"),
  phone: phoneSchema,
});

/** An id from the browser: checks the type, and PostgreSQL rejects some characters. */
export const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9]+$/.test(value);

/** The server still decides whether such a slot exists. */
export const slotSchema = z.object({
  slug: z.string().min(1).max(100),
  startsAt: z.iso.datetime().transform((value) => new Date(value)),
});

export const bookingSchema = personSchema.extend(slotSchema.shape);

export type Person = z.infer<typeof personSchema>;

export const registrationSchema = personSchema.extend({
  businessName: z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(80, "Не длиннее 80 символов"))
    .optional()
    .transform((value) => (value && hasVisibleText(value) ? value : null)),
  timezone: z
    .string()
    .optional()
    .transform((value) => parseTimezone(value) ?? DEFAULT_TIMEZONE),
});

export type Registration = z.infer<typeof registrationSchema>;

const weekdaySchema = z.number().int().min(1).max(7);
const hourSchema = z.number().min(0).max(1440).multipleOf(60);
const capacitySchema = z.number().int().min(1).max(50);

const allDifferent = <T>(items: T[], keyOf: (item: T) => unknown) =>
  new Set(items.map(keyOf)).size === items.length;

// The form cannot send anything else, so only an empty week needs its own message.
export const scheduleSchema = z
  .object({
    timezone: z.string().transform((value, ctx) => {
      const timezone = parseTimezone(value);
      if (timezone) return timezone;
      ctx.addIssue({ code: "custom", message: "Неизвестный часовой пояс" });
      return z.NEVER;
    }),
    capacity: capacitySchema,
    workingDays: z
      .array(
        z
          .object({ weekday: weekdaySchema, startMinute: hourSchema, endMinute: hourSchema })
          .refine((day) => day.startMinute < day.endMinute),
      )
      .min(1, NO_WORKING_DAYS)
      .max(7)
      .refine((days) => allDifferent(days, (day) => day.weekday)),
    slotCapacities: z
      .array(z.object({ weekday: weekdaySchema, startMinute: hourSchema, capacity: capacitySchema }))
      .max(7 * 24)
      .refine((slots) => allDifferent(slots, (slot) => `${slot.weekday}-${slot.startMinute}`)),
  })
  .transform((input): Schedule => ({
    ...input,
    // Keeps only slots that exist and really differ from the default.
    slotCapacities: input.slotCapacities.filter(
      ({ weekday, startMinute, capacity }) =>
        capacity !== input.capacity &&
        input.workingDays.some(
          (day) =>
            day.weekday === weekday && day.startMinute <= startMinute && startMinute < day.endMinute,
        ),
    ),
  }));

export type FieldErrors = Record<string, string | undefined>;

/** Keeps the first message of every invalid field. */
export function getFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}
