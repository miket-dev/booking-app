"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { CodeFormState } from "@/lib/code-form-state";
import { formatPhone } from "@/lib/phone";
import { phoneSchema, registrationSchema } from "@/lib/validation";
import { findUserByPhone, registerAdmin } from "@/server/auth";
import { confirmPhone } from "@/server/code-form";
import { createSession, deleteSession } from "@/server/session";

const loginSchema = z.object({ phone: phoneSchema });

export async function register(previous: CodeFormState, formData: FormData): Promise<CodeFormState> {
  const result = await confirmPhone(registrationSchema, previous, formData);
  if ("state" in result) return result.state;
  await createSession(await registerAdmin(result.data));
  redirect("/admin");
}

export async function login(previous: CodeFormState, formData: FormData): Promise<CodeFormState> {
  const result = await confirmPhone(loginSchema, previous, formData);
  if ("state" in result) return result.state;
  const user = await findUserByPhone(result.data.phone);
  if (!user) {
    const phone = formatPhone(result.data.phone);
    return { step: "stopped", values: {}, errors: {}, phone, attempt: previous.attempt + 1 };
  }
  await createSession(user.id);
  redirect(user.calendar ? "/admin" : "/me");
}

export async function logout() {
  await deleteSession();
  redirect("/");
}
