import { DayCell } from "@/components/ui/day-cell";
import { Icon } from "@/components/ui/icon";
import { cx } from "@/lib/cx";
import { addDays, formatMonth, formatShortWeekday } from "@/lib/dates";
import { addMonths, formatWeekMonths, getMonthGrid, startOfMonth, startOfWeek, type Day } from "./view";

type ArrowProps = {
  direction: "left" | "right";
  label: string;
  disabled?: boolean;
  onClick: () => void;
};

function Arrow({ direction, label, disabled, onClick }: ArrowProps) {
  return (
    <button
      type="button"
      aria-label={label}
      // Unlike disabled, keeps focus on the arrow when the first week is reached.
      aria-disabled={disabled}
      onClick={() => !disabled && onClick()}
      className="grid size-11 place-items-center rounded-control transition-colors hover:bg-sunken aria-disabled:cursor-not-allowed aria-disabled:opacity-35"
    >
      <Icon name={direction} />
    </button>
  );
}

type DayPickerProps = {
  days: Map<string, Day>;
  today: string;
  // Any date of the loaded month.
  anchor: string;
  // Monday of the week shown on a phone.
  week: string;
  selected: string;
  onSelect: (date: string) => void;
  onWeek: (monday: string) => void;
  // Loads another month: YYYY-MM, or a date when one week of it matters.
  onLoad: (date: string) => void;
};

/** A month on a computer, one week of it on a phone. */
export function DayPicker(props: DayPickerProps) {
  const { days, today, anchor, week, selected, onSelect, onWeek, onLoad } = props;
  const grid = getMonthGrid(anchor);
  const weeks = Array.from({ length: grid.days / 7 }, (_, index) => addDays(grid.from, index * 7));
  const loadMonth = (count: number) => onLoad(addMonths(anchor, count).slice(0, 7));

  const showWeek = (monday: string) => {
    if (monday >= grid.from && monday <= grid.to) onWeek(monday);
    else onLoad(monday < today ? today : monday);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between lg:hidden">
        <Arrow
          direction="left"
          label="Предыдущая неделя"
          disabled={week <= startOfWeek(today)}
          onClick={() => showWeek(addDays(week, -7))}
        />
        <h2 aria-live="polite" className="text-center first-letter:uppercase">
          {formatWeekMonths(week)}
        </h2>
        <Arrow
          direction="right"
          label="Следующая неделя"
          onClick={() => showWeek(addDays(week, 7))}
        />
      </div>
      <div className="mb-3 hidden items-center justify-between lg:flex">
        <Arrow
          direction="left"
          label="Предыдущий месяц"
          disabled={startOfMonth(anchor) <= startOfMonth(today)}
          onClick={() => loadMonth(-1)}
        />
        <h2 aria-live="polite" className="first-letter:uppercase">
          {formatMonth(anchor)}
        </h2>
        <Arrow
          direction="right"
          label="Следующий месяц"
          onClick={() => loadMonth(1)}
        />
      </div>

      <div aria-hidden="true" className="mb-1 grid grid-cols-7 gap-0.5 text-center text-sm text-ink-muted">
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index}>{formatShortWeekday(addDays(grid.from, index))}</span>
        ))}
      </div>
      {weeks.map((monday) => (
        <div
          key={monday}
          className={cx("grid-cols-7 gap-0.5 lg:mb-1 lg:grid", monday === week ? "grid" : "hidden")}
        >
          {Array.from({ length: 7 }, (_, index) => addDays(monday, index)).map((date) => (
            <div
              key={date}
              className={cx(startOfMonth(date) !== startOfMonth(anchor) && "lg:invisible")}
            >
              {date >= today && (
                <DayCell
                  date={date}
                  freeShare={days.get(date)?.freeShare ?? null}
                  selected={date === selected}
                  onSelect={() => onSelect(date)}
                />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
