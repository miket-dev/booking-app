import { formatMoment } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import type { OwnerBooking } from "@/server/owner-bookings";

export function PhoneLink({ phone }: { phone: string }) {
  return (
    <a
      href={`tel:${phone}`}
      className="inline-flex min-h-11 items-center justify-self-start whitespace-nowrap text-accent underline decoration-1 underline-offset-4 tabular-nums hover:decoration-2"
    >
      {formatPhone(phone)}
    </a>
  );
}

/** Bookings that cannot be changed any more, one per line. */
export function BookingRows({ bookings, timezone }: { bookings: OwnerBooking[]; timezone: string }) {
  return (
    <ul className="divide-y divide-line">
      {bookings.map(({ id, startsAt, name, phone, cancelledAt }) => (
        <li
          key={id}
          id={id}
          tabIndex={-1}
          className="grid items-center gap-x-4 px-4 py-2 focus-visible:-outline-offset-3 sm:grid-cols-[13rem_1fr_auto]"
        >
          <time dateTime={startsAt.toISOString()} className="font-semibold tabular-nums">
            {formatMoment(startsAt, timezone)}
          </time>
          <div className="min-w-0">
            <p className="wrap-anywhere">{name}</p>
            {cancelledAt && (
              <p className="text-sm text-ink-muted tabular-nums">
                Отмена {formatMoment(cancelledAt, timezone)}
              </p>
            )}
          </div>
          <PhoneLink phone={phone} />
        </li>
      ))}
    </ul>
  );
}
