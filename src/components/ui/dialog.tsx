"use client";

import { useEffect, useId, useRef } from "react";

type DialogProps = {
  // Keep the dialog mounted and toggle this, otherwise focus is lost on closing.
  open: boolean;
  // Can be called twice for one closing, so it must only reset state.
  onClose: () => void;
  title: string;
  children: React.ReactNode;
};

// The native element provides the focus trap, Escape and the inert background.
export function Dialog({ open, onClose, title, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);

  // The close event is late: after a quick reopen it must not close the dialog again.
  const handleClose = () => {
    if (!ref.current?.open) onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={handleClose}
      // State closes the dialog: otherwise a quick reopen could find it still open.
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[86dvh] w-[min(30rem,calc(100vw-2rem))] rounded-panel bg-surface p-6 text-ink backdrop:bg-backdrop"
    >
      <h2 id={titleId} className="mb-4 text-xl">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
