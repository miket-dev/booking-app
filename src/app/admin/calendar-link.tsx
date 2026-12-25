"use client";

import { Button, ButtonLink } from "@/components/ui/button";
import { useCopy } from "@/components/use-copy";
import { cx } from "@/lib/cx";

type CalendarLinkProps = { url: string; stacked?: boolean };

export function CalendarLink({ url, stacked }: CalendarLinkProps) {
  const copy = useCopy();

  return (
    <div className={cx("grid gap-3 min-[23rem]:grid-cols-[1fr_auto] max-sm:[&>*]:px-3 [&>a]:whitespace-nowrap", !stacked && "sm:grid-cols-[1fr_auto_auto]")}>
      <p
        className={cx(
          "col-span-full flex min-h-12 items-center rounded-control border border-line bg-sunken px-4 py-3 font-medium wrap-anywhere select-all",
          !stacked && "sm:col-span-1",
        )}
      >
        {url}
      </p>
      <Button onClick={() => copy(url, "Ссылка скопирована")}>Скопировать</Button>
      <ButtonLink href={new URL(url).pathname} variant="quiet">
        Открыть календарь
      </ButtonLink>
    </div>
  );
}
