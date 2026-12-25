import type { FieldErrors } from "@/lib/validation";

export type AuthState = {
  step: "form" | "code" | "unknown";
  // Raw values as typed, so nothing is lost between the steps.
  values: Record<string, string>;
  errors: FieldErrors;
  // Formatted number shown on the code step.
  phone?: string;
  // Changes with every answer; remounts the code input to clear it.
  attempt: number;
};

/** Everything typed except the code, which must be entered again. */
export function getTypedValues(formData: FormData) {
  const values: Record<string, string> = {};
  for (const [key, value] of formData) {
    if (typeof value === "string" && key !== "code") values[key] = value;
  }
  return values;
}
