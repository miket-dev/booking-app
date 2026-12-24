import { formatLongDay } from "@/lib/dates";
import { cx } from "@/lib/cx";

type DayCellProps = {
  date: string;
  // Share of free places from 0 to 1, or null when the day has no slots.
  // Overbooked slots must count as zero places, otherwise they hide free ones.
  freeShare: number | null;
  selected?: boolean;
  // Without a handler the cell is a plain picture.
  onSelect?: () => void;
};

export function DayCell({ date, freeShare, selected, onSelect }: DayCellProps) {
  const free = Math.min(Math.max(freeShare ?? 0, 0), 1);
  const className = cx(
    "flex h-13 w-full flex-col items-center justify-center gap-1.5 rounded-cell leading-none tabular-nums lg:h-12",
    selected
      ? "bg-accent font-semibold text-on-accent"
      : free > 0
        ? "font-medium"
        : "text-ink-muted",
  );
  const content = (
    <>
      {Number(date.slice(8))}
      <span
        aria-hidden="true"
        className={cx(
          "h-0.75 w-5 overflow-clip rounded-full",
          freeShare !== null && (selected ? "bg-on-accent/35" : "bg-line"),
        )}
      >
        <span
          className={cx("block h-full", selected ? "bg-on-accent" : "bg-accent")}
          style={{ width: `${free * 100}%` }}
        />
      </span>
    </>
  );

  if (!onSelect) return <div className={className}>{content}</div>;

  const status =
    freeShare === null ? "записи нет" : free > 0 ? "есть свободное время" : "всё занято";
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      aria-label={`${formatLongDay(date)}, ${status}`}
      onClick={onSelect}
      className={cx(
        className,
        "transition-colors focus-visible:z-1 focus-visible:outline-offset-0",
        !selected && "hover:bg-sunken",
      )}
    >
      {content}
    </button>
  );
}
