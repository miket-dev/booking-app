import { z } from "zod";
import { normalizePhone } from "./phone";

const DEFAULT_TIMEZONE = "Europe/Moscow";

function toTimezone(value: string | undefined) {
  try {
    // Offsets such as "+03:00" are valid for Intl but know nothing about clock changes.
    if (!value || !/^[A-Za-z]/.test(value)) return DEFAULT_TIMEZONE;
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return DEFAULT_TIMEZONE;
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

export const registrationSchema = personSchema.extend({
  businessName: z
    .string()
    .transform(cleanText)
    .pipe(z.string().max(80, "Не длиннее 80 символов"))
    .optional()
    .transform((value) => (value && hasVisibleText(value) ? value : null)),
  timezone: z.string().optional().transform(toTimezone),
});

export type Registration = z.infer<typeof registrationSchema>;

export type FieldErrors = Record<string, string | undefined>;

/** Keeps the first message of every invalid field. */
export function getFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}
