"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CodeForm } from "@/components/code-form";
import { PersonFields } from "@/components/person-fields";
import { Button } from "@/components/ui/button";
import { ErrorText } from "@/components/ui/error-text";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { cx } from "@/lib/cx";
import { formatDayMonth, formatLongDay, formatTime } from "@/lib/dates";
import { formatCapacity, formatSlotTime } from "@/lib/labels";
import { formatTimezone } from "@/lib/timezones";
import type { PublicSlot } from "@/server/public-calendar";
import { bookAsGuest, bookAsUser } from "./actions";

// The phone is already formatted: the phone library stays on the server.
export type Viewer = { name: string; phone: string };

const refusals: Record<string, string> = {
  full: "Это место только что заняли, выберите другое время.",
  duplicate: "Вы уже записаны на это время.",
  unavailable: "Это время больше недоступно, выберите другое.",
};

type BookingPanelProps = {
  slug: string;
  slot: PublicSlot | null;
  timezone: string;
  user: Viewer | null;
  person: Record<string, string>;
  onPersonChange: (name: string, value: string) => void;
  // Matters only on a phone: a computer always shows the form.
  formOpen: boolean;
  onOpenForm: () => void;
  onClose: () => void;
  onChooseAgain: () => void;
  onRefused: (refused: true) => void;
};

export function BookingPanel(props: BookingPanelProps) {
  const { slug, slot, timezone, user, person, formOpen, onOpenForm, onClose } = props;
  const { onChooseAgain, onRefused } = props;
  const router = useRouter();
  const showToast = useToast();
  const bodyRef = useRef<HTMLDivElement>(null);
  // A guest becomes a user while booking; the open form must not turn into a button.
  const [guest, setGuest] = useState(!user);

  const continueAsGuest = () => {
    showToast("Вы вышли из аккаунта. Подтвердите запись телефоном");
    setGuest(true);
    onOpenForm();
    // Updates the header as well.
    router.refresh();
  };

  useEffect(() => {
    if (formOpen && guest) bodyRef.current?.querySelector<HTMLElement>("input:not([type=hidden])")?.focus();
  }, [formOpen, guest]);

  if (!slot) {
    return (
      <aside aria-label="Запись" className="hidden border-l border-line p-6 lg:block">
        <h2>Ваша запись</h2>
        <p className="mt-2 text-ink-muted">Выберите время, и здесь появятся детали.</p>
      </aside>
    );
  }

  const when = `${formatDayMonth(slot.date)}, ${formatTime(slot.startMinute)}`;
  const weekday = formatLongDay(slot.date).split(",")[0];

  return (
    <aside
      aria-label={`Запись на ${when}`}
      className="fixed inset-x-0 bottom-0 z-20 max-h-[92dvh] overflow-auto rounded-t-panel bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-sheet lg:static lg:max-h-none lg:overflow-visible lg:rounded-none lg:border-l lg:border-line lg:p-6 lg:shadow-none"
    >
      <div className="flex items-start justify-between gap-3 tabular-nums">
        <div className="grid gap-0.5">
          <p className="text-xl leading-tight font-semibold">{when}</p>
          <p className="text-sm text-ink-muted first-letter:uppercase">
            {weekday}, {formatSlotTime(slot.startMinute)}.{" "}
            {formatTimezone(timezone, new Date(slot.startsAt))}
          </p>
          <p className="text-sm">{formatCapacity(slot.capacity)}</p>
        </div>
        <button
          type="button"
          aria-label={formOpen ? "Вернуться к выбору времени" : "Снять выбор"}
          onClick={onClose}
          className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-control hover:bg-sunken"
        >
          <Icon name="close" />
        </button>
      </div>
      <div ref={bodyRef} className="mt-4">
        {guest ? (
          <>
            <div className={cx("lg:hidden", formOpen && "hidden")}>
              <Button wide onClick={onOpenForm}>
                Записаться
              </Button>
            </div>
            <div
              className={cx(!formOpen && "max-lg:hidden")}
              onChange={(event) => {
                const { name, value } = event.target as unknown as HTMLInputElement;
                if (name !== "code") props.onPersonChange(name, value);
              }}
            >
              <CodeForm
                action={bookAsGuest}
                initialValues={person}
                confirmLabel="Подтвердить запись"
                renderFields={(state) => (
                  <>
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="startsAt" value={slot.startsAt} />
                    <PersonFields values={state.values} errors={state.errors} narrow />
                  </>
                )}
                renderStopped={(reason) => (
                  <Refusal {...{ reason, onChooseAgain, onRefused }}>
                    Имя и телефон мы запомнили, вводить их снова не придётся.
                  </Refusal>
                )}
              />
            </div>
          </>
        ) : (
          user && (
            <OneTap
              {...{ slug, slot, user, onChooseAgain, onRefused }}
              onSignedOut={continueAsGuest}
            />
          )
        )}
      </div>
    </aside>
  );
}

type RefusalProps = {
  reason: string;
  onChooseAgain: () => void;
  onRefused: (refused: true) => void;
  children?: React.ReactNode;
};

function Refusal({ reason, onChooseAgain, onRefused, children }: RefusalProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The pressed button is gone together with its focus.
    ref.current?.focus();
    onRefused(true);
  }, [onRefused]);

  return (
    <div ref={ref} tabIndex={-1} role="alert" className="grid gap-4 outline-none">
      <p className="font-semibold">{refusals[reason] ?? refusals.unavailable}</p>
      {children && <p>{children}</p>}
      <Button wide onClick={onChooseAgain}>
        Выбрать другое время
      </Button>
    </div>
  );
}

type OneTapProps = {
  slug: string;
  slot: PublicSlot;
  user: Viewer;
  onChooseAgain: () => void;
  onRefused: (refused: true) => void;
  onSignedOut: () => void;
};

/** A signed-in client confirms with one press, without the form and the code. */
function OneTap(props: OneTapProps) {
  const { slug, slot, user, onChooseAgain, onRefused, onSignedOut } = props;
  const [refusal, setRefusal] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const book = () => {
    if (pending) return;
    setError(undefined);
    startTransition(async () => {
      try {
        const { code } = await bookAsUser(slug, slot.startsAt);
        if (code === "signed-out") onSignedOut();
        else if (code === "busy") setError("Не удалось записаться. Попробуйте ещё раз");
        else setRefusal(code);
      } catch (failure) {
        // Success ends with a redirect, which is also thrown.
        unstable_rethrow(failure);
        setError("Не удалось записаться. Проверьте связь и попробуйте ещё раз");
      }
    });
  };

  if (refusal) {
    return <Refusal reason={refusal} onChooseAgain={onChooseAgain} onRefused={onRefused} />;
  }
  return (
    <div className="grid gap-4">
      <p>
        {user.name}, <span className="whitespace-nowrap tabular-nums">{user.phone}</span>
      </p>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <Button wide aria-disabled={pending} onClick={book}>
        Записаться
      </Button>
    </div>
  );
}
