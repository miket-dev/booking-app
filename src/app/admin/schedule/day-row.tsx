"use client";

import { Icon } from "@/components/ui/icon";
import { Switch } from "@/components/ui/switch";
import { cx } from "@/lib/cx";
import { formatTime } from "@/lib/dates";
import { pluralizatorFactory } from "@/lib/plural";
import { changeDay, describeOwnHours, type Draft } from "./draft";
import { SlotEditor } from "./slot-editor";

const DAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const bookingsWord = pluralizatorFactory("запись", "записи", "записей");

type HourSelectProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (hour: number) => void;
};

function HourSelect({ label, value, min, max, onChange }: HourSelectProps) {
  return (
    <span className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-h-11 w-17.5 appearance-none rounded-control border border-control-line bg-surface pl-2 text-[0.9375rem] tabular-nums"
      >
        {Array.from({ length: max - min + 1 }, (_, index) => min + index).map((hour) => (
          <option key={hour} value={hour}>
            {formatTime(hour * 60)}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center text-ink-muted">
        <Icon name="down" className="size-3.5 stroke-[2.5]" />
      </span>
    </span>
  );
}

type DayRowProps = {
  draft: Draft;
  index: number;
  open: boolean;
  onToggle: () => void;
  onChange: (draft: Draft) => void;
};

export function DayRow({ draft, index, open, onToggle, onChange }: DayRowProps) {
  const day = draft.days[index];
  const count = day.to - day.from;
  const own = describeOwnHours(draft, index);
  const bookings = `${count} ${bookingsWord(count)}`;

  return (
    <div className="grid items-center gap-x-2 px-3 py-2 min-[22.5rem]:grid-cols-[1fr_auto] sm:grid-cols-[11.25rem_auto_1fr]">
      <Switch
        label={DAYS[index]}
        checked={day.on}
        onChange={(on) => onChange(changeDay(draft, index, { on }))}
      />
      {!day.on && <span className="flex min-h-11 items-center text-ink-muted">Выходной</span>}
      {day.on && (
        <>
          <div className="flex items-center gap-1">
            <HourSelect
              label={`${DAYS[index]}, начало`}
              value={day.from}
              min={0}
              max={23}
              onChange={(from) => onChange(changeDay(draft, index, { from }))}
            />
            <span aria-hidden="true">–</span>
            <HourSelect
              label={`${DAYS[index]}, конец`}
              value={day.to}
              min={day.from + 1}
              max={24}
              onChange={(to) => onChange(changeDay(draft, index, { to }))}
            />
          </div>
          <div className="col-span-full flex items-center gap-3 sm:col-span-1 sm:pl-4">
            {/* The whole day as a line: shows which part of it is open. */}
            <span aria-hidden="true" className="relative h-1 flex-1 rounded-full bg-sunken">
              <span
                className="absolute inset-y-0 bg-accent"
                style={{ left: `${day.from / 0.24}%`, right: `${100 - day.to / 0.24}%` }}
              />
            </span>
            <button
              type="button"
              aria-expanded={open}
              aria-label={`${DAYS[index]}: ${bookings}, настроить формат по времени`}
              onClick={onToggle}
              className="inline-flex min-h-11 min-w-28 items-center justify-end gap-1 text-sm whitespace-nowrap tabular-nums hover:text-accent"
            >
              {bookings}
              <Icon
                name="down"
                className={cx("size-4.5 stroke-2 transition-transform", open && "rotate-180")}
              />
            </button>
          </div>
          {own && (
            <p className="col-span-full pb-2 text-sm text-ink-muted tabular-nums">{own}</p>
          )}
          {open && <SlotEditor draft={draft} index={index} onChange={onChange} />}
        </>
      )}
    </div>
  );
}
