import type { Metadata } from "next";
import { CancelBooking } from "@/components/cancel-booking";
import { History } from "@/components/history";
import { TextLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { formatDayMonth, formatLongDay, formatTime } from "@/lib/dates";
import { countPast } from "@/lib/labels";
import { pluralizatorFactory } from "@/lib/plural";
import { formatTimezone } from "@/lib/timezones";
import { getClientBookings, type ClientBooking } from "@/server/client-bookings";
import { requireUser } from "@/server/session";
import { cancelMyBooking } from "./actions";

export const metadata: Metadata = { title: "Мои записи" };

const cancelledWords = pluralizatorFactory(
  "отменённую запись",
  "отменённые записи",
  "отменённых записей",
);
const countCancelled = (count: number) => `${count} ${cancelledWords(count)}`;

const formatWhen = (booking: ClientBooking) =>
  `${formatDayMonth(booking.date)}, ${formatTime(booking.startMinute)}`;

export default async function MyBookingsPage() {
  const user = await requireUser();
  const now = new Date();
  const { upcoming, past, cancelled } = await getClientBookings(user.id, now);
  // Nobody tells the client about it, so this page has to.
  const hasNews = cancelled.some(
    ({ cancelledBy, startsAt }) => cancelledBy === "OWNER" && startsAt > now,
  );
  const isNew = upcoming.length + past.length + cancelled.length === 0;

  return (
    <main className="mx-auto max-w-220 px-4 pt-6 pb-18 lg:pt-8">
      <h1 tabIndex={-1} className="outline-none">
        Мои записи
      </h1>
      {upcoming.length > 0 ? (
        <Panel aria-label="Предстоящие" className="mt-4">
          <ul className="divide-y divide-line">
            {upcoming.map((booking) => (
              <Row key={booking.id} booking={booking}>
                {booking.started ? (
                  <p className="font-medium text-accent">Идёт сейчас</p>
                ) : (
                  <CancelBooking
                    bookingId={booking.id}
                    when={formatWhen(booking)}
                    who={booking.name}
                    hint="Место сразу смогут занять другие."
                    action={cancelMyBooking}
                  />
                )}
              </Row>
            ))}
          </ul>
        </Panel>
      ) : (
        <EmptyState title={isNew ? "Записей пока нет" : "Предстоящих записей нет"}>
          Откройте ссылку, которую вам прислали, и выберите время. Запись появится здесь.
        </EmptyState>
      )}
      {past.length + cancelled.length > 0 && (
        <Panel aria-label="История" className="mt-6 divide-y divide-line">
          {past.length > 0 && (
            <History title={countPast(past.length)}>
              <PastRows bookings={past} />
            </History>
          )}
          {cancelled.length > 0 && (
            <History title={countCancelled(cancelled.length)} open={hasNews}>
              <PastRows bookings={cancelled} />
            </History>
          )}
        </Panel>
      )}
    </main>
  );
}

function PastRows({ bookings }: { bookings: ClientBooking[] }) {
  return (
    <ul className="divide-y divide-line">
      {bookings.map((booking) => (
        <Row key={booking.id} booking={booking}>
          <TextLink href={`/c/${booking.slug}`} aria-label={`Записаться снова: ${booking.name}`}>
            Записаться снова
          </TextLink>
        </Row>
      ))}
    </ul>
  );
}

function Row({ booking, children }: { booking: ClientBooking; children: React.ReactNode }) {
  const weekday = formatLongDay(booking.date).split(",")[0];
  return (
    <li className="grid items-center justify-items-start gap-2 p-4 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <p className="text-lg leading-snug font-semibold tabular-nums">{formatWhen(booking)}</p>
        <p className="wrap-anywhere">{booking.name}</p>
        <p className="text-sm text-ink-muted first-letter:uppercase">
          {weekday}. {formatTimezone(booking.timezone, booking.startsAt)}
        </p>
        {booking.cancelledBy === "OWNER" && (
          <p className="text-sm font-medium">Отменил администратор</p>
        )}
      </div>
      {children}
    </li>
  );
}
