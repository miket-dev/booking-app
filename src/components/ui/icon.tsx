import { cx } from "@/lib/cx";

const paths = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  down: <path d="M6 9l6 6 6-6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  warning: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.5V13M12 16.4v.1" />,
  clock: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2" />,
  minus: <path d="M5 12h14" />,
  plus: <path d="M5 12h14M12 5v14" />,
};

export type IconName = keyof typeof paths;

// Decorative only: the control around the icon must have its own text or label.
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cx(
        "shrink-0 fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round]",
        className ?? "size-5 stroke-2",
      )}
    >
      {paths[name]}
    </svg>
  );
}
