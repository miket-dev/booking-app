import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

export function Panel({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cx("overflow-clip rounded-panel border border-line bg-surface shadow-panel", className)}
      {...props}
    />
  );
}
