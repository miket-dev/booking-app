import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Panel } from "@/components/ui/panel";
import { formatLongDay } from "@/lib/dates";
import { formatCapacity, formatSlotTime } from "@/lib/labels";
import { slotAt, toLocal } from "@/lib/slots";
import { formatTimezone } from "@/lib/timezones";
import { isId } from "@/lib/validation";
import { getClientBooking } from "@/server/booking";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Вы записаны" };

export default async function DonePage({ searchParams }: PageProps<"/c/[slug]/done">) {
  const user = await requireUser();
  const { id } = await searchParams;
  const booking = isId(id) ? await getClientBooking(id, user.id) : null;
  if (!booking || booking.status !== "ACTIVE") redirect("/me");

  const { calendar, startsAt } = booking;
  const { date, minute } = toLocal(startsAt, calendar.timezone);
  const capacity = slotAt(calendar, startsAt)?.capacity;

  return (
    <main className="mx-auto max-w-page px-4 pt-6 pb-18 lg:pt-8">
      <div className="mx-auto grid max-w-form gap-6 border-line sm:mt-6 sm:rounded-panel sm:border sm:bg-surface sm:p-8 sm:shadow-panel">
        <div className="flex items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
            <Icon name="check" className="size-5 stroke-[2.5]" />
          </span>
          <h1>Вы записаны</h1>
        </div>
        <Panel>
          <dl className="divide-y divide-line">
            <Row term="Дата">
              <span className="inline-block first-letter:uppercase">{formatLongDay(date)}</span>
            </Row>
            <Row term="Время">
              {formatSlotTime(minute)}
              <span className="block text-sm font-normal text-ink-muted">
                {formatTimezone(calendar.timezone, startsAt)}
              </span>
            </Row>
            {capacity && <Row term="Формат">{formatCapacity(capacity)}</Row>}
            <Row term="У кого">{calendar.name}</Row>
          </dl>
        </Panel>
        <ButtonLink href="/me" wide>
          Мои записи
        </ButtonLink>
        <p className="text-ink-muted">Если планы изменятся, отмените запись там же.</p>
      </div>
    </main>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-3 px-4 py-3.5">
      <dt className="text-ink-muted">{term}</dt>
      <dd className="font-medium wrap-anywhere tabular-nums">{children}</dd>
    </div>
  );
}
