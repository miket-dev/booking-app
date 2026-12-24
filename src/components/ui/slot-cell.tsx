import { cx } from "@/lib/cx";
import { pluralizatorFactory } from "@/lib/plural";
import { Icon } from "./icon";

const placesWord = pluralizatorFactory("место", "места", "мест");

const cellClass =
  "relative -mr-px -mb-px flex min-h-17 flex-col items-start justify-center gap-0.5 " +
  "border border-line px-3 py-2 text-left";

// Neighbouring cells share a border: each overlaps the next one by a pixel.
export function SlotGrid({ children, ...props }: Omit<React.ComponentProps<"div">, "className">) {
  return (
    <div
      className="grid grid-cols-3 pr-px pb-px *:first:rounded-tl-cell *:nth-3:rounded-tr-cell"
      {...props}
    >
      {children}
    </div>
  );
}

type SlotCellProps = {
  time: string;
  capacity: number;
  left: number;
  // The calendar has both formats, so an individual slot needs its own label.
  mixed?: boolean;
  selected?: boolean;
  mine?: boolean;
  // Without a handler the cell is a plain picture.
  onSelect?: () => void;
};

export function SlotCell({ time, capacity, left, mixed, selected, mine, onSelect }: SlotCellProps) {
  const group = capacity > 1;
  const free = left > 0;
  const few = group && free && left <= 2 && left < capacity;
  const taken = !free && !mine;

  let status: string;
  if (mine) status = "вы записаны";
  else if (!free) status = "занято";
  else if (!group) status = mixed ? "1 на 1" : "свободно";
  else status = few ? `осталось ${left}` : `${left} ${placesWord(left)}`;

  let spoken = status;
  if (free && !mine && group) spoken = `${few ? "осталось" : "свободно"} ${left} ${placesWord(left)}`;
  if (free && !mine && !group && mixed) spoken = `${status}, свободно`;
  // Voice control needs the visible text to be part of the name.
  if (selected) spoken = `выбрано, ${spoken}`;

  const className = cx(
    cellClass,
    selected
      ? "z-1 border-accent bg-accent text-on-accent"
      : taken
        ? "bg-sunken text-ink-muted"
        : "bg-surface",
  );
  const content = (
    <>
      <span className={cx("text-lg leading-tight tabular-nums", !taken && "font-semibold")}>
        {time}
      </span>
      <span
        className={cx(
          "text-xs leading-tight",
          !selected && (few && !mine ? "font-medium text-warn" : "text-ink-muted"),
        )}
      >
        {selected ? "выбрано" : status}
      </span>
      {selected && (
        <span className="absolute top-2.5 right-2">
          <Icon name="check" className="size-4.5 stroke-[2.5]" />
        </span>
      )}
      {group && free && !selected && (
        <span
          aria-hidden="true"
          className={cx("absolute bottom-0 left-0 h-0.5", few ? "bg-warn" : "bg-accent")}
          style={{ width: `${Math.min(left / capacity, 1) * 100}%` }}
        />
      )}
    </>
  );

  if (!onSelect) return <div className={className}>{content}</div>;
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      aria-label={`${time}, ${spoken}`}
      disabled={!free || mine}
      onClick={onSelect}
      className={cx(
        className,
        "transition-colors focus-visible:z-2 focus-visible:outline-offset-1 disabled:cursor-not-allowed",
        !selected && "enabled:hover:z-1 enabled:hover:border-accent enabled:hover:inset-ring enabled:hover:inset-ring-accent",
      )}
    >
      {content}
    </button>
  );
}

export function SlotCellSkeleton() {
  return <div aria-hidden="true" className={cx(cellClass, "animate-pulse bg-sunken")} />;
}
