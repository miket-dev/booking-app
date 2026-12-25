import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Мои записи" };

export default async function MyBookingsPage() {
  await requireUser();
  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1>Мои записи</h1>
      <EmptyState title="Записей пока нет">
        Откройте ссылку, которую вам прислали, и выберите время. Запись появится здесь.
      </EmptyState>
    </main>
  );
}
