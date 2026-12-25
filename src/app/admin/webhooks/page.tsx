import type { Metadata } from "next";
import { requireAdmin } from "@/server/session";
import { getWebhookSettings } from "@/server/webhook";
import { WebhookSettings } from "./webhook-settings";

export const metadata: Metadata = { title: "Webhook" };

export default async function WebhooksPage() {
  const { calendar } = await requireAdmin();
  const { webhookUrl, webhookSecret } = await getWebhookSettings(calendar.id);

  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1>Webhook</h1>
      <p className="mt-2 mb-6 max-w-[68ch] text-ink-muted">
        О каждой новой записи сервис сообщает вашей системе. Пока адрес не указан, данные получает
        встроенный тестовый приёмник.
      </p>
      <WebhookSettings url={webhookUrl ?? ""} secret={webhookSecret} />
    </main>
  );
}
