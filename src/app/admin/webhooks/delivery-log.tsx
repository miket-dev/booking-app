import { EmptyState } from "@/components/ui/empty-state";
import { Icon, type IconName } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { cx } from "@/lib/cx";
import { formatMoment } from "@/lib/dates";
import { pluralizatorFactory } from "@/lib/plural";
import type { Delivery } from "@/server/webhook";
import { ResendButton } from "./resend-button";

const attemptsWord = pluralizatorFactory("попытка", "попытки", "попыток");

const statuses: Record<Delivery["status"], { text: string; icon: IconName; className: string }> = {
  DELIVERED: { text: "Доставлено", icon: "check", className: "text-accent" },
  PENDING: { text: "Ожидает", icon: "clock", className: "text-ink-muted" },
  FAILED: { text: "Ошибка", icon: "warning", className: "text-danger" },
};

const REDIRECTS = [301, 302, 303, 307, 308];

function explain({ status, lastError, responseCode, booking }: Delivery) {
  if (status === "DELIVERED") return "Внешняя система приняла данные.";
  const kept =
    booking.status === "CANCELLED"
      ? "Запись с тех пор отменили, об отмене сервис не сообщает."
      : "Запись клиента сохранена, данные можно отправить ещё раз.";
  if (lastError === "timeout") return `Внешняя система не ответила за 5 секунд. ${kept}`;
  if (lastError === "blocked") return `Адрес ведёт во внутреннюю сеть, отправка запрещена. ${kept}`;
  if (lastError === "network") return `Не удалось соединиться с внешней системой. ${kept}`;
  if (lastError === "secret") {
    return `Не удалось прочитать секрет подписи. Если вы его ещё не заменили, сделайте это. ${kept}`;
  }
  if (responseCode && REDIRECTS.includes(responseCode)) {
    return `Адрес перенаправляет запрос (код ${responseCode}). Укажите конечный адрес. ${kept}`;
  }
  if (lastError === "status") return `Внешняя система ответила кодом ${responseCode}. ${kept}`;
  return "Ответа ещё нет. Если это длится больше минуты, отправьте данные ещё раз.";
}

export function DeliveryLog({ deliveries, timezone }: { deliveries: Delivery[]; timezone: string }) {
  if (deliveries.length === 0) {
    return (
      <EmptyState title="Отправок пока нет">
        Первая появится, когда клиент запишется по вашей ссылке.
      </EmptyState>
    );
  }
  return (
    <Panel aria-label="Последние отправки">
      <ul className="divide-y divide-line">
        {deliveries.map((delivery) => (
          <Row key={delivery.id} delivery={delivery} timezone={timezone} />
        ))}
      </ul>
    </Panel>
  );
}

function Row({ delivery, timezone }: { delivery: Delivery; timezone: string }) {
  const { id, createdAt, status, responseCode, attempts, url, payload, booking } = delivery;
  const { text, icon, className } = statuses[status];
  const sentAt = formatMoment(createdAt, timezone);
  const who = `${booking.firstName} ${booking.lastName}`;

  return (
    <li>
      <details className="group">
        <summary className="grid min-h-13 list-none grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2.5 hover:bg-sunken focus-visible:-outline-offset-3 sm:grid-cols-[10rem_1fr_auto_auto] [&::-webkit-details-marker]:hidden">
          <time dateTime={createdAt.toISOString()} className="col-start-1 row-start-1 font-semibold tabular-nums">
            {sentAt}
          </time>
          <span className="col-start-1 row-start-2 min-w-0 wrap-anywhere tabular-nums sm:col-start-2 sm:row-start-1">
            {who}, {formatMoment(booking.startsAt, timezone)}
            {booking.status === "CANCELLED" && (
              <span className="text-ink-muted">, запись отменена</span>
            )}
          </span>
          <span
            className={cx(
              "col-start-1 row-start-3 inline-flex items-center gap-1.5 text-sm font-medium tabular-nums",
              "sm:col-start-3 sm:row-start-1",
              className,
            )}
          >
            <Icon name={icon} className="size-4.5 stroke-2" />
            {text}
            {responseCode && `, ${responseCode}`}
          </span>
          <span className="row-start-1 transition-transform group-open:rotate-180 max-sm:row-span-3 sm:col-start-4">
            <Icon name="down" />
          </span>
        </summary>
        <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-3 px-4 pt-1 pb-4">
          <p>{explain(delivery)}</p>
          {url && (
            <p className="text-sm wrap-anywhere text-ink-muted">
              {attempts} {attemptsWord(attempts)}, {status === "DELIVERED" ? "принято на" : "последняя на"}{" "}
              {url}
            </p>
          )}
          <ResendButton deliveryId={id} label={`${who}, ${sentAt}`} delivered={status === "DELIVERED"} />
          <pre
            tabIndex={0}
            role="region"
            aria-label="Данные запроса, JSON"
            className="w-full rounded-control bg-sunken p-4 text-sm wrap-anywhere whitespace-pre-wrap"
          >
            {JSON.stringify(payload, null, 2)}
          </pre>
        </div>
      </details>
    </li>
  );
}
