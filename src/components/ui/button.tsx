import Link from "next/link";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

const variants = {
  main: "bg-accent text-on-accent enabled:hover:bg-accent-hover [a&]:hover:bg-accent-hover",
  quiet: "border border-control-line bg-surface enabled:hover:bg-sunken [a&]:hover:bg-sunken",
  danger: "bg-danger text-page",
};

type Style = { variant?: keyof typeof variants; small?: boolean; wide?: boolean };

const buttonClass = ({ variant = "main", small, wide }: Style) =>
  cx(
    "inline-flex items-center justify-center gap-2 rounded-control py-2 text-center font-medium",
    "transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    small ? "min-h-11 px-4" : "min-h-12 px-5",
    wide && "w-full",
  );

export function Button({
  variant,
  small,
  wide,
  type = "button",
  ...props
}: Style & Omit<ComponentProps<"button">, "className">) {
  return <button type={type} className={buttonClass({ variant, small, wide })} {...props} />;
}

export function ButtonLink({
  variant,
  small,
  wide,
  ...props
}: Style & Omit<ComponentProps<typeof Link>, "className">) {
  return <Link className={buttonClass({ variant, small, wide })} {...props} />;
}
