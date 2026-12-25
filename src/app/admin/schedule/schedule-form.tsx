"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ErrorText } from "@/components/ui/error-text";
import { Select } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { Stepper } from "@/components/ui/stepper";
import { useToast } from "@/components/ui/toast";
import type { Schedule } from "@/lib/slots";
import type { AffectedSlot } from "@/server/schedule";
import { save } from "./actions";
import { AffectedDialog } from "./affected-dialog";
import { DayRow } from "./day-row";
import {
  applyToWorkingDays,
  formatHours,
  getSourceDay,
  hoursOf,
  MAX_GROUP,
  MIN_GROUP,
  toDraft,
  toSchedule,
  type Draft,
} from "./draft";
import { FormatChoice } from "./format-choice";

const DAYS_GENITIVE = [
  "понедельника", "вторника", "среды", "четверга", "пятницы", "субботы", "воскресенья",
];

type ScheduleFormProps = {
  schedule: Schedule;
  isNew: boolean;
  timezones: { value: string; label: string }[];
};

export function ScheduleForm({ schedule, isNew, timezones }: ScheduleFormProps) {
  const router = useRouter();
  const showToast = useToast();
  const daysRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => toDraft(schedule));
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [affected, setAffected] = useState<AffectedSlot[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const source = getSourceDay(draft);
  const canApply = draft.days.filter((day) => day.on).length > 1;

  const change = (next: Draft) => {
    setDraft(next);
    setError(undefined);
  };

  const submit = (confirmed: boolean) => {
    if (pending) return;
    setError(undefined);
    if (!draft.days.some((day) => day.on)) {
      setError("Включите хотя бы один рабочий день");
      daysRef.current?.querySelector("input")?.focus();
      return;
    }
    startTransition(async () => {
      try {
        const result = await save(toSchedule(draft), confirmed);
        if (result.ok) {
          if (!result.first) showToast("Расписание сохранено");
          router.push(result.first ? "/admin/ready" : "/admin");
        } else if (result.code === "affected") {
          setAffected(result.slots);
          setConfirming(true);
        } else {
          setConfirming(false);
          setError(
            result.code === "invalid"
              ? result.message
              : "Не удалось сохранить. Попробуйте ещё раз",
          );
        }
      } catch (failure) {
        // A lost session ends with a redirect, which is also thrown.
        unstable_rethrow(failure);
        setConfirming(false);
        setError("Не удалось сохранить. Проверьте связь и попробуйте ещё раз");
      }
    });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
      className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_23.75rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-18 lg:gap-y-6"
    >
      <section aria-label="Рабочие дни" className="lg:row-span-2">
        <Panel>
          <div ref={daysRef} className="divide-y divide-line">
            {draft.days.map((_, index) => (
              <DayRow
                key={index}
                draft={draft}
                index={index}
                open={openDay === index}
                onToggle={() => setOpenDay(openDay === index ? null : index)}
                onChange={change}
              />
            ))}
          </div>
        </Panel>
        <div className="mt-4 grid justify-items-start gap-2">
          <Button
            variant="quiet"
            small
            disabled={!canApply}
            onClick={() => {
              change(applyToWorkingDays(draft));
              showToast("Применено к рабочим дням");
            }}
          >
            Применить к рабочим дням
          </Button>
          <p className="text-sm text-ink-muted tabular-nums">
            {canApply
              ? `Возьмём часы и форматы ${DAYS_GENITIVE[source]}: ${formatHours(hoursOf(draft.days[source]))}`
              : "Включите хотя бы два дня, чтобы скопировать часы и форматы из одного в другой"}
          </p>
        </div>
      </section>

      <div className="grid gap-6">
        <FormatChoice group={draft.group} onChange={(group) => change({ ...draft, group })} />
        {draft.group && (
          <Stepper
            label="Максимум участников"
            value={draft.groupSize}
            min={MIN_GROUP}
            max={MAX_GROUP}
            onChange={(groupSize) => change({ ...draft, groupSize })}
          />
        )}
        <Select
          label="Часовой пояс"
          value={draft.timezone}
          onChange={(event) => change({ ...draft, timezone: event.target.value })}
        >
          {timezones.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </div>

      {/* A direct child of the form, so on a phone it stays in view from the very top. */}
      <div className="sticky bottom-0 z-5 -mx-4 grid gap-2 border-t border-line bg-page px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:border-0 lg:p-0">
          {error && <ErrorText role="alert">{error}</ErrorText>}
          {/* A disabled button would lose focus, and the dialog could not return it. */}
          <Button type="submit" wide aria-disabled={pending}>
            {isNew ? "Сохранить и получить ссылку" : "Сохранить расписание"}
          </Button>
      </div>

      <AffectedDialog
        slots={affected}
        open={confirming}
        pending={pending}
        onClose={() => setConfirming(false)}
        onConfirm={() => submit(true)}
      />
    </form>
  );
}
