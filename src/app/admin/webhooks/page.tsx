import type { Metadata } from "next";
import { requireAdmin } from "@/server/session";
import { getDeliveries, getWebhookSettings } from "@/server/webhook";
import { DeliveryLog } from "./delivery-log";
import { WebhookSettings } from "./webhook-settings";

export const metadata: Metadata = { title: "Webhook" };

export default async function WebhooksPage() {
  const { calendar } = await requireAdmin();
  const [{ webhookUrl, webhookSecret }, deliveries] = await Promise.all([
    getWebhookSettings(calendar.id),
    getDeliveries(calendar.id),
  ]);

  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1>Webhook</h1>
      <p className="mt-2 mb-6 max-w-[68ch] text-ink-muted">
        О каждой новой записи сервис сообщает вашей системе. Пока адрес не указан, данные получает
        встроенный тестовый приёмник.
      </p>
      <WebhookSettings url={webhookUrl ?? ""} secret={webhookSecret} />
      <h2 className="mt-8 mb-3">Последние отправки</h2>
      <DeliveryLog deliveries={deliveries} timezone={calendar.timezone} />
    </main>
  );
}
