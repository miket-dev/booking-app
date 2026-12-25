"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { ErrorText } from "./ui/error-text";
import { useToast } from "./ui/toast";

type CancelBookingProps = {
  bookingId: string;
  // Date and time, then the other side of the booking.
  when: string;
  who: string;
  hint: string;
  // A shorter label for a dense list.
  short?: boolean;
  // Returns false when the booking has started or is already cancelled.
  action: (bookingId: string) => Promise<boolean>;
};

/** A control close to the button that stays on the page when its row is gone. */
function findNeighbour(button: HTMLElement | null) {
  // A participant's row is inside the row of the group.
  for (let row = button?.closest("li"); row; row = row.parentElement?.closest("li")) {
    for (const other of [row.nextElementSibling, row.previousElementSibling]) {
      const control = other?.querySelector<HTMLElement>("summary, button");
      if (control) return control;
    }
  }
}

/** A button with a confirmation. The page needs an h1 with tabIndex -1 to receive focus. */
export function CancelBooking({ bookingId, when, who, hint, short, action }: CancelBookingProps) {
  const showToast = useToast();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  const cancel = () => {
    if (pending) return;
    setError(false);
    const neighbour = findNeighbour(buttonRef.current);
    startTransition(async () => {
      try {
        const done = await action(bookingId);
        showToast(done ? "Запись отменена" : "Запись уже отменена или началась");
        flushSync(() => setOpen(false));
        const heading = document.querySelector<HTMLElement>("main h1");
        (neighbour?.isConnected ? neighbour : heading)?.focus({ preventScroll: true });
      } catch (failure) {
        unstable_rethrow(failure);
        setError(true);
        // Escape may have closed it while the request was on its way.
        setOpen(true);
      }
    });
  };

  return (
    <>
      <Button
        ref={buttonRef}
        variant="quiet"
        small
        aria-label={`Отменить запись: ${when}, ${who}`}
        onClick={() => {
          setError(false);
          setOpen(true);
        }}
      >
        {short ? "Отменить" : "Отменить запись"}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Отменить запись?">
        {/* A long list has as many of these, so an unused one stays empty. */}
        {open && (
          <div className="grid gap-4">
            <p className="wrap-anywhere">
              <strong className="font-semibold tabular-nums">{when}</strong>
              <br />
              {who}
            </p>
            <p className="text-ink-muted">{hint}</p>
            {error && (
              <ErrorText role="alert">Не удалось отменить. Проверьте связь и попробуйте ещё раз</ErrorText>
            )}
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Button
                variant="quiet"
                aria-disabled={pending}
                onClick={() => !pending && setOpen(false)}
              >
                Оставить
              </Button>
              <Button variant="danger" aria-disabled={pending} onClick={cancel}>
                Отменить запись
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
