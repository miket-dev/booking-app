import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { History } from "@/components/history";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { addDays, formatDayMonth, formatLongDay } from "@/lib/dates";
import { countPast, getCalendarName } from "@/lib/labels";
import { localDate } from "@/lib/slots";
import { formatTimezone } from "@/lib/timezones";
import { getCalendarUrl } from "@/lib/urls";
import { getClientCancellations, getOwnerDays, getOwnerPast } from "@/server/owner-bookings";
import { requireAdmin } from "@/server/session";
import { BookingRows } from "./booking-rows";
import { CalendarLink } from "./calendar-link";
import { MoreLink } from "./more-link";
import { SlotBookings } from "./slot-bookings";

export const metadata: Metadata = { title: "Записи клиентов" };

const DAYS_PER_PAGE = 7;

/** A page number from the address; anything else means the first page. */
const toPage = (value: string | string[] | undefined) =>
  Math.max(1, Math.floor(Number(value)) || 1);

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const { calendar, ...owner } = await requireAdmin();
  if (!calendar.slug) redirect("/admin/schedule");

  const now = new Date();
  const today = localDate(now, calendar.timezone);
  const labels: Record<string, string> = { [today]: "Сегодня", [addDays(today, 1)]: "Завтра" };
  const params = await searchParams;
  const pages = toPage(params.pages);
  const pastPages = toPage(params.past);
  const [days, cancellations, past] = await Promise.all([
    getOwnerDays(calendar.id, now),
    getClientCancellations(calendar.id, now),
    getOwnerPast(calendar.id, now, pastPages),
  ]);
  const isNew = days.length + cancellations.length + past.total === 0;
  const shown = days.slice(0, pages * DAYS_PER_PAGE);

  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1 tabIndex={-1} className="mb-4 wrap-anywhere outline-none">
        {getCalendarName({ ...calendar, owner })}
      </h1>
      <CalendarLink url={getCalendarUrl(calendar.slug)} />
      {days.length === 0 && (
        <EmptyState title={isNew ? "Записей пока нет" : "Предстоящих записей нет"}>
          Скопируйте ссылку и отправьте её клиентам. Новые записи появятся здесь.
        </EmptyState>
      )}
      {!isNew && (
        <p className="mt-6 text-sm text-ink-muted">{formatTimezone(calendar.timezone, now)}</p>
      )}
      {shown.map(({ date, slots }) => (
        <section key={date} className="mt-5">
          <h2 id={date} tabIndex={-1} className="mb-2 first-letter:uppercase">
            {labels[date] ?? formatLongDay(date).split(",")[0]}{" "}
            <span className="font-normal text-ink-muted">{formatDayMonth(date)}</span>
          </h2>
          <Panel>
            <ul className="divide-y divide-line">
              {slots.map((slot) => (
                <SlotBookings key={slot.startsAt.getTime()} date={date} slot={slot} />
              ))}
            </ul>
          </Panel>
        </section>
      ))}
      <div className="mt-4 empty:hidden">
        <MoreLink
          href={`/admin?pages=${pages + 1}&past=${pastPages}`}
          nextId={days[shown.length]?.date ?? null}
        >
          Показать следующие дни
        </MoreLink>
      </div>
      {cancellations.length > 0 && (
        <section aria-labelledby="cancellations" className="mt-8">
          <h2 id="cancellations" className="mb-2">
            Отменили клиенты
          </h2>
          <Panel>
            <BookingRows bookings={cancellations} timezone={calendar.timezone} />
          </Panel>
        </section>
      )}
      {past.total > 0 && (
        <Panel aria-label="История" className="mt-8">
          <History title={countPast(past.total)} open={pastPages > 1}>
            <BookingRows bookings={past.bookings} timezone={calendar.timezone} />
            {/* Always rendered: the link moves focus after the last portion, too. */}
            <div className="border-t border-line px-4 py-1 empty:hidden">
              <MoreLink href={`/admin?pages=${pages}&past=${pastPages + 1}`} nextId={past.nextId}>
                Показать ещё
              </MoreLink>
            </div>
          </History>
        </Panel>
      )}
    </main>
  );
}
