import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { requireAdmin } from "@/server/session";

export const metadata: Metadata = { title: "Записи клиентов" };

export default async function AdminPage() {
  const { firstName, lastName, calendar } = await requireAdmin();
  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1>{calendar.businessName ?? `${firstName} ${lastName}`}</h1>
      <EmptyState title="Расписание ещё не настроено">
        Когда вы его настроите, здесь появятся ссылка для клиентов и их записи.
      </EmptyState>
    </main>
  );
}
