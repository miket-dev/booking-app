import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { addDays, formatDayMonth, formatLongDay } from "@/lib/dates";
import { getCalendarName } from "@/lib/labels";
import { localDate } from "@/lib/slots";
import { formatTimezone } from "@/lib/timezones";
import { getCalendarUrl } from "@/lib/urls";
import { getOwnerDays } from "@/server/owner-bookings";
import { requireAdmin } from "@/server/session";
import { CalendarLink } from "./calendar-link";
import { MoreDays } from "./more-days";
import { SlotBookings } from "./slot-bookings";

export const metadata: Metadata = { title: "Записи клиентов" };

const DAYS_PER_PAGE = 7;

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const { calendar, ...owner } = await requireAdmin();
  if (!calendar.slug) redirect("/admin/schedule");

  const now = new Date();
  const today = localDate(now, calendar.timezone);
  const labels: Record<string, string> = { [today]: "Сегодня", [addDays(today, 1)]: "Завтра" };
  const days = await getOwnerDays(calendar.id, now);
  const pages = Math.max(1, Math.floor(Number((await searchParams).pages)) || 1);
  const shown = days.slice(0, pages * DAYS_PER_PAGE);

  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1 tabIndex={-1} className="mb-4 wrap-anywhere outline-none">
        {getCalendarName({ ...calendar, owner })}
      </h1>
      <CalendarLink url={getCalendarUrl(calendar.slug)} />
      {days.length === 0 && (
        <EmptyState title="Записей пока нет">
          Скопируйте ссылку и отправьте её клиентам. Новые записи появятся здесь.
        </EmptyState>
      )}
      {days.length > 0 && (
        <p className="mt-6 text-sm text-ink-muted">{formatTimezone(calendar.timezone, now)}</p>
      )}
      {shown.map(({ date, slots }) => (
        <section key={date} className="mt-5">
          <h2 id={date} tabIndex={-1} className="mb-2 outline-none first-letter:uppercase">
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
      <MoreDays pages={pages} nextDay={days[shown.length]?.date ?? null} />
    </main>
  );
}
