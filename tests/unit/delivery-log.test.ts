import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { DeliveryLog } from "@/app/admin/webhooks/delivery-log";
import type { Delivery } from "@/server/webhook";

vi.mock("@/app/admin/webhooks/resend-button", () => ({ ResendButton: () => null }));

const render = (change: Partial<Delivery>) => {
  const delivery: Delivery = {
    id: "1",
    createdAt: new Date(),
    status: "FAILED",
    attempts: 3,
    url: "https://crm.example/hooks",
    responseCode: null,
    lastError: "status",
    payload: {},
    booking: { firstName: "Анна", lastName: "Лаврова", startsAt: new Date(), status: "ACTIVE" },
    ...change,
  };
  return renderToStaticMarkup(
    createElement(DeliveryLog, { deliveries: [delivery], timezone: "Europe/Moscow" }),
  );
};

test.each([
  [{ responseCode: 301 }, "Адрес перенаправляет запрос (код 301). Укажите конечный адрес"],
  [{ responseCode: 308 }, "Адрес перенаправляет запрос (код 308)"],
  [{ responseCode: 304 }, "Внешняя система ответила кодом 304"],
  [{ responseCode: 500 }, "Внешняя система ответила кодом 500"],
  [{ lastError: "secret" }, "Не удалось прочитать секрет подписи"],
  [{ lastError: "timeout" }, "не ответила за 5 секунд"],
  [{ status: "DELIVERED", responseCode: 200, lastError: null }, "Внешняя система приняла данные"],
] as [Partial<Delivery>, string][])("the journal explains %j", (change, text) => {
  expect(render(change)).toContain(text);
});
