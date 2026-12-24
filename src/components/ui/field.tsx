import { useId, type ComponentProps } from "react";
import { cx } from "@/lib/cx";
import { Icon } from "./icon";

const controlClass =
  "min-h-12 w-full min-w-0 rounded-control border border-control-line bg-surface px-4 " +
  "tabular-nums placeholder:text-ink-muted aria-invalid:border-2 aria-invalid:border-danger";

type Shared = { label: string; optional?: boolean; error?: string };

function Wrapper({
  id,
  label,
  optional,
  error,
  children,
}: Shared & { id: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
        {optional && <span className="font-normal text-ink-muted"> (необязательно)</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="flex gap-1.5 text-sm text-danger">
          <Icon name="warning" className="mt-px size-4.5 stroke-2" />
          {error}
        </p>
      )}
    </div>
  );
}

// Keeps the caller's own description next to the error text.
const errorProps = (id: string, error?: string, describedBy?: string) => ({
  "aria-invalid": error ? true : undefined,
  "aria-describedby": cx(describedBy, error && `${id}-error`) || undefined,
});

export function Field({
  label,
  optional,
  error,
  "aria-describedby": describedBy,
  ...props
}: Shared & Omit<ComponentProps<"input">, "className" | "id">) {
  const id = useId();
  return (
    <Wrapper {...{ id, label, optional, error }}>
      <input id={id} className={controlClass} {...props} {...errorProps(id, error, describedBy)} />
    </Wrapper>
  );
}

export function Select({
  label,
  optional,
  error,
  "aria-describedby": describedBy,
  ...props
}: Shared & Omit<ComponentProps<"select">, "className" | "id">) {
  const id = useId();
  return (
    <Wrapper {...{ id, label, optional, error }}>
      <span className="relative grid">
        {/* React resets a form after its action; the key makes a new default value apply. */}
        <select
          key={String(props.defaultValue)}
          id={id}
          className={cx(controlClass, "appearance-none pr-10")}
          {...props}
          {...errorProps(id, error, describedBy)}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-ink-muted">
          <Icon name="down" />
        </span>
      </span>
    </Wrapper>
  );
}
