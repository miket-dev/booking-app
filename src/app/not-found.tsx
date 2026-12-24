import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Страница не найдена" };

export default function NotFound() {
  return (
    <main className="mx-auto grid max-w-form justify-items-start gap-4 px-4 py-12">
      <h1>Страница не найдена</h1>
      <p>Проверьте адрес или начните с главной.</p>
      <ButtonLink href="/">На главную</ButtonLink>
    </main>
  );
}
