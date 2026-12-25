"use client";

import { ErrorScreen } from "@/components/error-screen";
import "./globals.css";

// Replaces the root layout when it fails itself: the header reads the session from the database.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ru">
      <body className="font-sans">
        <title>Ошибка | Запишись</title>
        <ErrorScreen retry={retry} />
      </body>
    </html>
  );
}
