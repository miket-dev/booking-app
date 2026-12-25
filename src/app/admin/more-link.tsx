"use client";

import { useEffect, useRef } from "react";
import { TextLink } from "@/components/ui/button";

type MoreLinkProps = {
  href: string;
  // Element id of the first item still hidden; null when everything is shown.
  nextId: string | null;
  children: string;
};

/** The new items appear above the link, so focus moves to the first of them. */
export function MoreLink({ href, nextId, children }: MoreLinkProps) {
  const requested = useRef<string>(null);

  useEffect(() => {
    if (!requested.current || requested.current === nextId) return;
    document.getElementById(requested.current)?.focus({ preventScroll: true });
    requested.current = null;
  }, [nextId]);

  if (!nextId) return null;
  return (
    <TextLink
      href={href}
      scroll={false}
      onClick={() => {
        requested.current = nextId;
      }}
    >
      {children}
    </TextLink>
  );
}
