"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatDayMonth, formatShortWeekday, formatTime } from "@/lib/dates";
import { pluralizatorFactory } from "@/lib/plural";
import type { AffectedSlot } from "@/server/schedule";

const SHOWN = 10;
const bookingsWord = pluralizatorFactory("запись", "записи", "записей");

type AffectedDialogProps = {
  slots: AffectedSlot[];
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function AffectedDialog({ slots, open, pending, onClose, onConfirm }: AffectedDialogProps) {
  const rest = slots.length - SHOWN;
  return (
    <Dialog open={open} onClose={onClose} title="Есть записи, которые не подходят">
      <div className="grid gap-4">
        <p>Они останутся в силе. Если запись больше не нужна, её придётся отменить отдельно.</p>
        <ul
          tabIndex={0}
          aria-label="Время с записями"
          className="max-h-[36dvh] divide-y divide-line overflow-auto border-y border-line tabular-nums focus-visible:outline-offset-0"
        >
          {slots.slice(0, SHOWN).map((slot) => (
            <li key={`${slot.date} ${slot.startMinute}`} className="py-2">
              <span className="font-medium">
                {formatShortWeekday(slot.date)}, {formatDayMonth(slot.date)},{" "}
                {formatTime(slot.startMinute)}
              </span>
              <span className="block text-sm text-ink-muted">
                {slot.bookings} {bookingsWord(slot.bookings)},{" "}
                {slot.capacity === 0
                  ? "время вне нового расписания"
                  : `новый лимит: ${slot.capacity}`}
              </span>
            </li>
          ))}
        </ul>
        {rest > 0 && <p className="text-sm text-ink-muted">И ещё время с записями: {rest}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Button variant="quiet" onClick={onClose}>
            Вернуться
          </Button>
          <Button onClick={onConfirm} aria-disabled={pending}>
            Всё равно сохранить
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
