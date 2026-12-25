"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";

const DURATION_MS = 3500;

const ToastContext = createContext<(text: string) => void>(() => {});

/** Returns a function that shows a short message; it survives moving to another page. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [text, setText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(""), DURATION_MS);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      {/* Always in the page, otherwise screen readers miss the first message. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 top-3 z-40 grid justify-items-center lg:top-auto lg:bottom-8"
      >
        {text && <p className="rounded-control bg-ink px-4 py-3 text-page">{text}</p>}
      </div>
    </ToastContext>
  );
}
