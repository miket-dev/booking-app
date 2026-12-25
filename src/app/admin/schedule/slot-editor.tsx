"use client";

import { useRef, useState } from "react";
import { LinkButton } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Stepper } from "@/components/ui/stepper";
import { cx } from "@/lib/cx";
import { formatTime } from "@/lib/dates";
import {
  capacityAt,
  formatHours,
  hoursOf,
  MAX_GROUP,
  MIN_GROUP,
  setCapacity,
  usualCapacity,
  type Draft,
} from "./draft";

type SlotEditorProps = { draft: Draft; index: number; onChange: (draft: Draft) => void };

export function SlotEditor({ draft, index, onChange }: SlotEditorProps) {
  const hoursRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const usual = usualCapacity(draft);
  const hours = hoursOf(draft.days[index]);
  // Hours cut off by a new interval stay out without a separate cleanup.
  const selected = hours.filter((hour) => picked.includes(hour));
  const capacities = new Set(selected.map((hour) => capacityAt(draft, index, hour)));
  const common = capacities.size === 1 ? [...capacities][0] : null;

  const apply = (capacity: number) => onChange(setCapacity(draft, index, selected, capacity));
  const toggle = (hour: number) =>
    setPicked(selected.includes(hour) ? selected.filter((item) => item !== hour) : [...selected, hour]);

  return (
    <div className="col-span-full -mx-3 -mb-2 grid gap-4 border-t border-line bg-page px-3 py-4">
      <p className="text-sm text-ink-muted">
        {selected.length > 0
          ? "Можно выбрать сразу несколько."
          : "Выберите время, для которого нужен другой формат."}
      </p>
      <div ref={hoursRef} className="grid grid-cols-3 pr-px pb-px sm:grid-cols-6">
        {hours.map((hour) => {
          const capacity = capacityAt(draft, index, hour);
          const on = selected.includes(hour);
          return (
            <button
              key={hour}
              type="button"
              aria-pressed={on}
              aria-label={`${formatTime(hour * 60)}, ${capacity > 1 ? `группа до ${capacity}` : "индивидуально, 1 на 1"}`}
              onClick={() => toggle(hour)}
              className={cx(
                "relative -mr-px -mb-px flex min-h-14 flex-col items-start justify-center gap-0.5 border border-line px-3 py-2 text-left transition-colors focus-visible:z-2 focus-visible:outline-offset-1",
                on
                  ? "z-1 border-accent bg-accent text-on-accent"
                  : "bg-surface hover:z-1 hover:border-accent",
              )}
            >
              <span className="text-lg leading-tight font-semibold tabular-nums">
                {formatTime(hour * 60)}
              </span>
              <span
                className={cx(
                  "text-xs leading-tight",
                  !on && (capacity === usual ? "text-ink-muted" : "font-medium text-accent"),
                )}
              >
                {capacity > 1 ? `до ${capacity}` : "1 на 1"}
              </span>
              {on && (
                <span className="absolute top-2 right-1.5">
                  <Icon name="check" className="size-4.5 stroke-[2.5]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {selected.length > 0 && (
        <>
          <fieldset>
            <legend className="font-medium tabular-nums">Формат для {formatHours(selected)}</legend>
            <div className="mt-2 grid max-w-90 grid-cols-2 overflow-clip rounded-control border border-control-line bg-surface">
              {[
                { title: "Индивидуальный", checked: common === 1, capacity: 1 },
                {
                  title: "Групповой",
                  checked: common !== null && common > 1,
                  capacity: draft.groupSize,
                },
              ].map((option) => (
                <label
                  key={option.title}
                  className="relative grid min-h-11 cursor-pointer place-items-center px-1 has-checked:bg-accent has-checked:font-medium has-checked:text-on-accent has-focus-visible:outline-3 has-focus-visible:-outline-offset-4 has-focus-visible:outline-focus"
                >
                  <input
                    type="radio"
                    name={`slot-format-${index}`}
                    checked={option.checked}
                    onChange={() => apply(option.capacity)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                  {option.title}
                </label>
              ))}
            </div>
          </fieldset>
          {common !== null && common > 1 && (
            <Stepper
              label="Максимум участников"
              value={common}
              min={MIN_GROUP}
              max={MAX_GROUP}
              onChange={apply}
            />
          )}
          {common === null && (
            <p className="text-sm text-ink-muted">
              У выбранного времени разные настройки. Новый формат применится ко всему.
            </p>
          )}
          {selected.some((hour) => capacityAt(draft, index, hour) !== usual) && (
            <LinkButton
              onClick={() => {
                apply(usual);
                // This button disappears, so focus returns to the chosen time.
                hoursRef.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
              }}
            >
              Вернуть обычный формат
            </LinkButton>
          )}
        </>
      )}
    </div>
  );
}
