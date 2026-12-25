import { Icon } from "./ui/icon";

type HistoryProps = {
  // What is hidden, with the number: "12 прошедших записей".
  title: string;
  open?: boolean;
  children: React.ReactNode;
};

/** A list that stays closed until it is needed. */
export function History({ title, open, children }: HistoryProps) {
  return (
    <details className="group" open={open}>
      <summary className="flex min-h-13 list-none items-center justify-between gap-3 px-4 py-2 font-medium hover:bg-sunken focus-visible:-outline-offset-3 [&::-webkit-details-marker]:hidden">
        <span className="tabular-nums">
          <span className="group-open:hidden">Показать</span>
          <span className="hidden group-open:inline">Скрыть</span> {title}
        </span>
        <span className="transition-transform group-open:rotate-180">
          <Icon name="down" />
        </span>
      </summary>
      <div className="border-t border-line">{children}</div>
    </details>
  );
}
