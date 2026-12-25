"use client";

import { Button } from "./ui/button";

export function ErrorScreen({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto grid max-w-form justify-items-start gap-4 px-4 py-12">
      <h1>Что-то пошло не так</h1>
      <p>Попробуйте ещё раз. Если не поможет, обновите страницу чуть позже.</p>
      <Button onClick={retry}>Попробовать ещё раз</Button>
    </main>
  );
}
