import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TextLink } from "@/components/ui/button";
import { getCalendarUrl } from "@/lib/urls";
import { requireAdmin } from "@/server/session";
import { CalendarLink } from "../calendar-link";

export const metadata: Metadata = { title: "Ссылка готова" };

export default async function ReadyPage() {
  const { calendar } = await requireAdmin();
  if (!calendar.slug) redirect("/admin/schedule");

  return (
    <main className="mx-auto max-w-page px-4 pt-6 pb-18 lg:pt-8">
      <div className="mx-auto grid max-w-form gap-6 border-line sm:mt-6 sm:rounded-panel sm:border sm:bg-surface sm:p-8 sm:shadow-panel">
        <div className="grid gap-4">
          <h1>Ссылка готова</h1>
          <p>Отправьте её клиентам. Они увидят свободное время и запишутся сами.</p>
        </div>
        <CalendarLink url={getCalendarUrl(calendar.slug)} stacked />
        <TextLink href="/admin">Перейти к записям</TextLink>
      </div>
    </main>
  );
}
