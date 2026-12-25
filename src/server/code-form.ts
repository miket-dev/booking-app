import type { z } from "zod";
import { getTypedValues, type CodeFormState } from "@/lib/code-form-state";
import { formatPhone } from "@/lib/phone";
import { getFieldErrors } from "@/lib/validation";
import { verifyCode } from "./auth";

// Both steps validate everything again: nothing is stored between them.
export async function confirmPhone<T extends { phone: string }>(
  schema: z.ZodType<T>,
  previous: CodeFormState,
  formData: FormData,
): Promise<{ data: T } | { state: CodeFormState }> {
  const values = getTypedValues(formData);
  const code = formData.get("code");
  const base = { values, errors: {}, attempt: previous.attempt + 1 };

  const result = schema.safeParse(values);
  if (!result.success) {
    return { state: { ...base, step: "form", errors: getFieldErrors(result.error) } };
  }
  const codeStep = { ...base, step: "code" as const, phone: formatPhone(result.data.phone) };
  if (typeof code !== "string") return { state: codeStep };
  if (await verifyCode(result.data.phone, code)) return { data: result.data };
  const message =
    code.length < 4 ? "Введите все 4 цифры" : "Код не подошёл. Проверьте цифры и введите ещё раз";
  return { state: { ...codeStep, errors: { code: message } } };
}
