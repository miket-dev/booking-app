"use client";

import { useEffect, useRef } from "react";
import { TextLink } from "@/components/ui/button";

type MoreDaysProps = {
  pages: number;
  // The first day still hidden; null when everything is shown.
  nextDay: string | null;
};

/** The new days appear above the link, so focus moves to the first of them. */
export function MoreDays({ pages, nextDay }: MoreDaysProps) {
  const requested = useRef<string>(null);

  useEffect(() => {
    if (!requested.current || requested.current === nextDay) return;
    document.getElementById(requested.current)?.focus({ preventScroll: true });
    requested.current = null;
  }, [nextDay]);

  if (!nextDay) return null;
  return (
    <p className="mt-4">
      <TextLink
        href={`/admin?pages=${pages + 1}`}
        scroll={false}
        onClick={() => {
          requested.current = nextDay;
        }}
      >
        Показать следующие дни
      </TextLink>
    </p>
  );
}
