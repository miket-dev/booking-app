import { CancelBooking } from "@/components/cancel-booking";
import { Icon } from "@/components/ui/icon";
import { cx } from "@/lib/cx";
import { formatDayMonth, formatTime } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { pluralizatorFactory } from "@/lib/plural";
import type { OwnerSlot } from "@/server/owner-bookings";
import { cancelClientBooking } from "./actions";

const bookingsWord = pluralizatorFactory("запись", "записи", "записей");

/** One person in a line, or a group that opens to show its participants. */
export function SlotBookings({ date, slot }: { date: string; slot: OwnerSlot }) {
  const { startMinute, capacity, started, bookings } = slot;
  const count = bookings.length;
  const time = formatTime(startMinute);
  const when = `${formatDayMonth(date)}, ${time}`;
  const over = capacity !== null && count > capacity;
  const notes = [
    started && "Идёт сейчас",
    capacity === null && "Вне расписания",
    over && "Больше лимита",
  ].filter(Boolean);
  const note = notes.length > 0 && (
    <span className={cx("text-sm", capacity === null || over ? "font-medium text-warn" : "text-ink-muted")}>
      {notes.join(". ")}
    </span>
  );

  if (count === 1 && (capacity === null || capacity === 1)) {
    return (
      <li className="px-4 py-1">
        <Person booking={bookings[0]} when={when} started={started} time={time} />
        {note && <p className="pb-1 sm:pl-17">{note}</p>}
      </li>
    );
  }

  return (
    <li>
      <details className="group">
        <summary
          className={cx(
            "grid min-h-13 list-none grid-cols-[56px_1fr_auto] items-center gap-3 px-4 py-1",
            "hover:bg-sunken focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden",
          )}
        >
          <time className="font-semibold tabular-nums">{time}</time>
          <span className="flex flex-wrap items-center gap-x-3">
            {capacity !== null && (
              <span aria-hidden="true" className="h-1 w-18 overflow-clip rounded-full bg-sunken">
                <span
                  className={cx("block h-full", over ? "bg-warn" : "bg-accent")}
                  style={{ width: `${Math.min(count / capacity, 1) * 100}%` }}
                />
              </span>
            )}
            <span className="tabular-nums">
              {capacity !== null && <span className="sr-only">Записано </span>}
              {capacity === null ? `${count} ${bookingsWord(count)}` : `${count} из ${capacity}`}
            </span>
            {note}
          </span>
          <span className="transition-transform group-open:rotate-180">
            <Icon name="down" />
          </span>
          <span className="sr-only">Участники</span>
        </summary>
        <ul className="border-t border-line bg-page px-4 py-2 sm:pl-21">
          {bookings.map((booking) => (
            <li key={booking.id} className="py-1">
              <Person booking={booking} when={when} started={started} />
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

type PersonProps = { booking: OwnerSlot["bookings"][number]; when: string; started: boolean; time?: string };

function Person({ booking: { id, name, phone }, when, started, time }: PersonProps) {
  return (
    <div className="grid min-h-11 grid-cols-[1fr_auto] items-center gap-x-2 sm:grid-cols-[1fr_auto_auto] sm:gap-x-4">
      <div className="col-span-2 flex min-w-0 gap-3 max-sm:pt-1 sm:col-span-1">
        {time && <time className="w-14 shrink-0 font-semibold tabular-nums">{time}</time>}
        <span className="min-w-0 wrap-anywhere">{name}</span>
      </div>
      <a
        href={`tel:${phone}`}
        className="inline-flex min-h-11 items-center justify-self-start whitespace-nowrap text-accent underline decoration-1 underline-offset-4 tabular-nums hover:decoration-2"
      >
        {formatPhone(phone)}
      </a>
      {!started && (
        <CancelBooking
          short
          bookingId={id}
          when={when}
          who={name}
          hint="Место сразу освободится. Клиент увидит отмену в своих записях, но сообщение ему не придёт."
          action={cancelClientBooking}
        />
      )}
    </div>
  );
}
