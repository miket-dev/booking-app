import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Returns the number in E.164, or null. Without a plus sign it is treated as Russian. */
export function normalizePhone(input: string): string | null {
  // Contact apps may add invisible direction marks to copied numbers.
  const cleaned = input.replace(/\p{Cf}/gu, "").trim();
  const phone = parsePhoneNumberFromString(cleaned, { defaultCountry: "RU", extract: false });
  return phone?.isValid() ? phone.number : null;
}

export function formatPhone(phone: string): string {
  const russian = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  if (russian) return `+7 ${russian[1]} ${russian[2]}-${russian[3]}-${russian[4]}`;
  return parsePhoneNumberFromString(phone)?.formatInternational() ?? phone;
}
