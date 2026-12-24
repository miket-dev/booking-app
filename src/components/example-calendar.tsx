import { addDays, formatLongDay, formatShortWeekday } from "@/lib/dates";
import { DayCell } from "./ui/day-cell";
import { Panel } from "./ui/panel";
import { SlotCell, SlotGrid } from "./ui/slot-cell";

// Fictional data: free share of each day of the week, starting with Sunday.
const FREE_SHARES = [null, 0, 0.3, 0.45, 0.6, 0.7, 0.35];

const SLOTS = [
  { time: "12:00", capacity: 1, left: 1 },
  { time: "13:00", capacity: 1, left: 0 },
  { time: "14:00", capacity: 8, left: 6 },
  { time: "15:00", capacity: 8, left: 6 },
  { time: "16:00", capacity: 8, left: 5 },
  { time: "17:00", capacity: 8, left: 8 },
  { time: "18:00", capacity: 8, left: 2 },
  { time: "19:00", capacity: 8, left: 7 },
  { time: "20:00", capacity: 8, left: 7 },
];

const freeShareOf = (date: string) => FREE_SHARES[new Date(date).getUTCDay()];

/** A picture of the client calendar; nothing in it can be pressed. */
export function ExampleCalendar({ today }: { today: string }) {
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index));
  const selected = days.slice(1).find((date) => freeShareOf(date)) ?? days[1];
  const title = formatLongDay(selected);

  return (
    <Panel aria-labelledby="example-title" className="-mx-4 p-4 max-sm:rounded-none max-sm:border-x-0 sm:mx-0 lg:p-6">
      <h2 id="example-title">Студия йоги «Тихий час»</h2>
      <p className="mb-4 text-sm text-ink-muted">Пример: так календарь видит клиент</p>
      {/* Meaningless without the colours; the heading below names the selected day. */}
      <div aria-hidden="true" className="grid grid-cols-7 gap-0.5">
        {days.map((date) => (
          <div key={date} className="grid gap-1 text-center">
            <span className="text-sm text-ink-muted">{formatShortWeekday(date)}</span>
            <DayCell date={date} freeShare={freeShareOf(date)} selected={date === selected} />
          </div>
        ))}
      </div>
      <div className="mt-5 mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="first-letter:uppercase">{title}</h3>
        <span className="text-sm text-ink-muted">Время по Москве (GMT+3)</span>
      </div>
      <SlotGrid>
        {SLOTS.map((slot) => (
          <SlotCell key={slot.time} mixed {...slot} />
        ))}
      </SlotGrid>
    </Panel>
  );
}
