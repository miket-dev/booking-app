import type { FieldErrors } from "./validation";

export type CodeFormState = {
  step: "form" | "code" | "stopped";
  // Raw values as typed, so nothing is lost between the steps.
  values: Record<string, string>;
  errors: FieldErrors;
  // Why the code step ended without success; chooses the text to show.
  reason?: string;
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
