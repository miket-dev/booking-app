import type { ComponentProps } from "react";
import { Icon } from "./icon";

export function ErrorText({ children, ...props }: Omit<ComponentProps<"p">, "className">) {
  return (
    <p className="flex gap-1.5 text-sm text-danger" {...props}>
      <Icon name="warning" className="mt-px size-4.5 stroke-2" />
      {children}
    </p>
  );
}
