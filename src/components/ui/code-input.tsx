"use client";

import { useId, useState } from "react";
import { cx } from "@/lib/cx";
import { ErrorText } from "./error-text";

const LENGTH = 4;

// One real input lies over four drawn cells, so paste and SMS autofill keep working.
export function CodeInput({ name, error }: { name: string; error?: string }) {
  const id = useId();
  const [code, setCode] = useState("");

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        Код из 4 цифр
      </label>
      <div className="relative w-66 max-w-full">
        <input
          id={id}
          name={name}
          value={code}
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={error ? true : undefined}
          aria-describedby={cx(`${id}-hint`, error && `${id}-error`)}
          // The caret is invisible, so it must always be where the highlighted cell is.
          onSelect={({ currentTarget: input }) => {
            const end = input.value.length;
            if (input.selectionStart !== end) input.setSelectionRange(end, end);
          }}
          onChange={(event) => {
            const { form, value } = event.target;
            const digits = value.replace(/\D/g, "").slice(0, LENGTH);
            setCode(digits);
            // Wait for the state update, otherwise the form would send the old value.
            if (digits.length === LENGTH && digits !== code) setTimeout(() => form?.requestSubmit());
          }}
          className="peer absolute inset-0 z-1 size-full opacity-0"
        />
        <div
          aria-hidden="true"
          className="grid grid-cols-4 gap-3 peer-focus:[&>[data-next]]:outline-3 peer-focus:[&>[data-next]]:outline-offset-2 peer-focus:[&>[data-next]]:outline-focus"
        >
          {Array.from({ length: LENGTH }, (_, index) => (
            <span
              key={index}
              data-next={index === Math.min(code.length, LENGTH - 1) || undefined}
              className={cx(
                "grid h-14 place-items-center rounded-control border bg-surface text-2xl font-semibold tabular-nums",
                error ? "border-danger" : code[index] ? "border-accent" : "border-control-line",
              )}
            >
              {code[index]}
            </span>
          ))}
        </div>
      </div>
      {error && (
        <ErrorText id={`${id}-error`}>{error}</ErrorText>
      )}
      <p id={`${id}-hint`} className="mt-2 rounded-control bg-accent-soft px-4 py-3 text-sm">
        Тестовый код: 0000
      </p>
    </div>
  );
}
