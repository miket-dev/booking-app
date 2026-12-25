import type { Metadata } from "next";
import { getTimezoneOptions } from "@/lib/timezones";
import { getSchedule } from "@/server/schedule";
import { requireAdmin } from "@/server/session";
import { ScheduleForm } from "./schedule-form";

export const metadata: Metadata = { title: "Расписание" };

export default async function SchedulePage() {
  const { calendar } = await requireAdmin();
  const schedule = await getSchedule(calendar.id);
  const isNew = !calendar.slug;

  return (
    <main className="mx-auto max-w-page px-4 pt-6 pb-18 lg:px-8 lg:pt-8">
      <h1>{isNew ? "Когда к вам можно записаться?" : "Расписание"}</h1>
      <p className="mt-2 max-w-[68ch] text-ink-muted">
        Каждая запись длится 60 минут. Откройте день, если для части времени нужен другой формат.
        {!isNew && " Если измените часы, уже созданные записи останутся."}
      </p>
      <ScheduleForm
        schedule={schedule}
        isNew={isNew}
        timezones={getTimezoneOptions(schedule.timezone, new Date())}
      />
    </main>
  );
}
