"use client";

import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { resend } from "./actions";

type ResendButtonProps = { deliveryId: string; label: string; delivered: boolean };

export function ResendButton({ deliveryId, label, delivered }: ResendButtonProps) {
  const showToast = useToast();
  const [pending, startTransition] = useTransition();

  const send = () => {
    if (pending) return;
    startTransition(async () => {
      try {
        const done = await resend(deliveryId);
        const refused = delivered
          ? "Повтор не принят, но данные уже были доставлены"
          : "Внешняя система не приняла данные";
        showToast(done ? "Доставлено" : refused);
      } catch (failure) {
        unstable_rethrow(failure);
        showToast("Не удалось отправить. Проверьте связь и попробуйте ещё раз");
      }
    });
  };

  return (
    <Button
      small
      variant={delivered ? "quiet" : "main"}
      aria-disabled={pending}
      aria-label={`${pending ? "Отправляем" : "Отправить повторно"}: ${label}`}
      onClick={send}
    >
      {pending ? "Отправляем" : "Отправить повторно"}
    </Button>
  );
}
