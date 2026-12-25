"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { cx } from "@/lib/cx";

type CalendarLinkProps = { url: string; stacked?: boolean };

export function CalendarLink({ url, stacked }: CalendarLinkProps) {
  const showToast = useToast();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("Ссылка скопирована");
    } catch {
      showToast("Не получилось скопировать. Выделите ссылку вручную");
    }
  };

  return (
    <div className={cx("grid grid-cols-[minmax(0,1fr)_auto] gap-3 max-sm:[&>*]:px-3 [&>a]:whitespace-nowrap", !stacked && "sm:grid-cols-[1fr_auto_auto]")}>
      <p
        className={cx(
          "col-span-2 flex min-h-12 items-center rounded-control border border-line bg-sunken px-4 py-3 font-medium wrap-anywhere select-all",
          !stacked && "sm:col-span-1",
        )}
      >
        {url}
      </p>
      <Button onClick={copy}>Скопировать</Button>
      <ButtonLink href={new URL(url).pathname} variant="quiet">
        Открыть календарь
      </ButtonLink>
    </div>
  );
}
