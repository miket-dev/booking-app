import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { formatPhone } from "@/lib/phone";
import { getCurrentUser } from "@/server/session";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Регистрация" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user?.calendar) redirect("/admin");
  // A client who wants their own calendar does not have to type everything again.
  const initialValues = user
    ? { firstName: user.firstName, lastName: user.lastName, phone: formatPhone(user.phone) }
    : undefined;
  return <RegisterForm initialValues={initialValues} />;
}
