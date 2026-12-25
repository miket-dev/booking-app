"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { formatPhone } from "@/lib/phone";
import { getFieldErrors, phoneSchema, registrationSchema } from "@/lib/validation";
import { findUserByPhone, registerAdmin, verifyCode } from "@/server/auth";
import { createSession, deleteSession } from "@/server/session";
import { getTypedValues, type AuthState } from "./state";

const loginSchema = z.object({ phone: phoneSchema });

// Both steps validate everything again: nothing is stored between them.
async function checkForm<T extends { phone: string }>(
  schema: z.ZodType<T>,
  previous: AuthState,
  formData: FormData,
): Promise<{ data: T } | { state: AuthState }> {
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

export async function register(previous: AuthState, formData: FormData): Promise<AuthState> {
  const result = await checkForm(registrationSchema, previous, formData);
  if ("state" in result) return result.state;
  await createSession(await registerAdmin(result.data));
  redirect("/admin");
}

export async function login(previous: AuthState, formData: FormData): Promise<AuthState> {
  const result = await checkForm(loginSchema, previous, formData);
  if ("state" in result) return result.state;
  const user = await findUserByPhone(result.data.phone);
  if (!user) {
    const phone = formatPhone(result.data.phone);
    return { step: "unknown", values: {}, errors: {}, phone, attempt: previous.attempt + 1 };
  }
  await createSession(user.id);
  redirect(user.calendar ? "/admin" : "/me");
}

export async function logout() {
  await deleteSession();
  redirect("/");
}
