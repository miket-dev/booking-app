import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { getCalendarUrl } from "@/lib/urls";
import { requireAdmin } from "@/server/session";
import { CalendarLink } from "./calendar-link";

export const metadata: Metadata = { title: "Записи клиентов" };

export default async function AdminPage() {
  const { firstName, lastName, calendar } = await requireAdmin();
  if (!calendar.slug) redirect("/admin/schedule");

  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1 className="mb-4">{calendar.businessName ?? `${firstName} ${lastName}`}</h1>
      <CalendarLink url={getCalendarUrl(calendar.slug)} />
      <EmptyState title="Записей пока нет">
        Скопируйте ссылку и отправьте её клиентам. Новые записи появятся здесь.
      </EmptyState>
    </main>
  );
}
