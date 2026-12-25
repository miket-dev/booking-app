import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { addDays } from "@/lib/dates";
import { describeFormats, getFormats } from "@/lib/labels";
import { formatPhone } from "@/lib/phone";
import { localDate } from "@/lib/slots";
import { findFreeDay, getAvailability, getPublicCalendar } from "@/server/public-calendar";
import { getCurrentUser } from "@/server/session";
import { CalendarView } from "./calendar-view";
import { getMonthGrid, parseDateParam, toAnchor } from "./view";

export const metadata: Metadata = {
  title: "Выбор времени",
  // The link is meant for the clients of one business, not for search results.
  robots: { index: false },
};

export default async function CalendarPage({ params, searchParams }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const [calendar, user] = await Promise.all([getPublicCalendar(slug), getCurrentUser()]);
  if (!calendar) notFound();

  const { id, name, schedule } = calendar;
  const now = new Date();
  const today = localDate(now, schedule.timezone);
  const requested = parseDateParam((await searchParams).date, today);
  const viewerId = user?.id ?? null;
  const anchor = requested
    ? toAnchor(requested, today)
    : ((await findFreeDay(id, schedule, viewerId, now, today)) ?? today);
  const { from, to, days } = getMonthGrid(anchor);
  const [slots, later] = await Promise.all([
    getAvailability(id, schedule, viewerId, now, from, days),
    findFreeDay(id, schedule, viewerId, now, addDays(to, 1)),
  ]);
  const formats = getFormats(schedule);

  return (
    <CalendarView
      slug={slug}
      name={name}
      about={describeFormats(formats)}
      mixed={formats.individual && formats.group}
      timezone={schedule.timezone}
      workingWeekdays={schedule.workingDays.map((day) => day.weekday)}
      today={today}
      requested={requested}
      anchor={anchor}
      slots={slots}
      laterFreeDay={later}
      user={user && { name: `${user.firstName} ${user.lastName}`, phone: formatPhone(user.phone) }}
    />
  );
}
