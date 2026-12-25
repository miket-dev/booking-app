"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import { SlotCell, SlotCellSkeleton, SlotGrid } from "@/components/ui/slot-cell";
import { cx } from "@/lib/cx";
import { formatDayMonth, formatLongDay, formatTime } from "@/lib/dates";
import { formatTimezone } from "@/lib/timezones";
import type { PublicSlot } from "@/server/public-calendar";
import { BookingPanel, type Viewer } from "./booking-panel";
import { DayPicker } from "./day-picker";
import {
  findNearestFreeDay,
  getMonthGrid,
  groupByDay,
  isMonth,
  pickInitialDay,
  startOfMonth,
  startOfWeek,
} from "./view";

const ON_WEEKDAY = [
  "В понедельник", "Во вторник", "В среду", "В четверг", "В пятницу", "В субботу", "В воскресенье",
];

// The same width as the lg breakpoint in globals.css.
const WIDE = "(min-width: 62.5rem)";

const subscribeToWidth = (onChange: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

type CalendarViewProps = {
  slug: string;
  name: string;
  about: string;
  mixed: boolean;
  timezone: string;
  workingWeekdays: number[];
  today: string;
  // Day or month from the address; null opens the nearest free day.
  requested: string | null;
  anchor: string;
  slots: PublicSlot[];
  laterFreeDay: string | null;
  user: Viewer | null;
};

export function CalendarView(props: CalendarViewProps) {
  const { slug, timezone, today, requested, anchor, slots, laterFreeDay, user } = props;
  const router = useRouter();
  const wide = useSyncExternalStore(subscribeToWidth, () => matchMedia(WIDE).matches, () => true);
  const slotsRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [loading, startLoading] = useTransition();
  const days = useMemo(() => groupByDay(slots), [slots]);

  const getInitialView = () => {
    const day = pickInitialDay(days, anchor, !!requested && isMonth(requested));
    return { day, week: startOfWeek(day) };
  };
  const [view, setView] = useState(getInitialView);
  const [slot, setSlot] = useState<PublicSlot | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  // The server has refused the chosen time, so what is shown here is out of date.
  const [refused, setRefused] = useState(false);
  const [person, setPerson] = useState<Record<string, string>>({});

  const reset = () => {
    setSlot(null);
    setFormOpen(false);
    setRefused(false);
  };

  // Another date has arrived. Data for the day already shown changes nothing here.
  const [shown, setShown] = useState(requested);
  if (shown !== requested) {
    setShown(requested);
    if (requested !== view.day) {
      setView(getInitialView());
      reset();
    }
  }

  const sheet = !!slot && formOpen && !wide;
  useEffect(() => {
    if (!sheet) return;
    // The page header is outside of this component but also under the sheet.
    const header = document.querySelector<HTMLElement>("body > header");
    header?.setAttribute("inert", "");
    document.body.style.overflow = "hidden";
    return () => {
      header?.removeAttribute("inert");
      document.body.style.overflow = "";
    };
  }, [sheet]);

  useEffect(() => {
    // On a phone the booking bar must not cover the time just chosen.
    if (slot && !matchMedia(WIDE).matches) {
      slotsRef.current
        ?.querySelector("[aria-pressed=true]")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [slot]);

  const load = useCallback(
    (date: string) =>
      startLoading(() => router.replace(`/c/${slug}?date=${date}`, { scroll: false })),
    [router, slug],
  );

  // A refresh can move the month of a bare link; a phone also shows days of the next one.
  const grid = getMonthGrid(anchor);
  const misplaced = wide
    ? startOfMonth(view.day) !== startOfMonth(anchor)
    : view.day < grid.from || view.day > grid.to;
  useEffect(() => {
    if (misplaced) load(view.day);
  }, [misplaced, view.day, load]);

  const selectDay = (day: string) => {
    setView({ day, week: startOfWeek(day) });
    reset();
  };

  const showDay = (date: string) => {
    if (startOfMonth(date) === startOfMonth(anchor)) selectDay(date);
    else load(date);
    headingRef.current?.focus();
  };

  // On a phone the first step back closes the form, the next one drops the time.
  const closePanel = () => {
    if (refused) return chooseAgain();
    const button = slotsRef.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    flushSync(() => {
      if (sheet) setFormOpen(false);
      else setSlot(null);
    });
    button?.focus();
  };

  const chooseAgain = () => {
    flushSync(reset);
    headingRef.current?.focus();
    // The date keeps this day on the screen even when its last place is gone.
    if (requested === view.day) startLoading(() => router.refresh());
    else load(view.day);
  };

  const waiting = loading || misplaced;
  const day = days.get(view.day);
  const free = !!day?.freeShare;
  const weekday = new Date(view.day).getUTCDay() || 7;
  const nearest = findNearestFreeDay(days, view.day, laterFreeDay);
  let closedText = "На сегодня запись закончилась.";
  if (!props.workingWeekdays.includes(weekday)) closedText = `${ON_WEEKDAY[weekday - 1]} записи нет.`;
  else if (day?.slots.some((item) => item.mine && item.left > 0)) {
    closedText = `На ${formatDayMonth(view.day)} вы уже записаны.`;
  } else if (day) closedText = `На ${formatDayMonth(view.day)} всё занято.`;
  else if (view.day !== today) closedText = `На ${formatDayMonth(view.day)} записи нет.`;

  return (
    <main
      onKeyDown={(event) => event.key === "Escape" && slot && closePanel()}
      className={cx("mx-auto max-w-page px-4 pt-6 lg:px-8 lg:pt-8 lg:pb-18", slot ? "pb-56" : "pb-18")}
    >
      <div inert={sheet} className="mb-6 grid gap-1">
        <h1 className="wrap-anywhere">{props.name}</h1>
        <p className="text-ink-muted">{props.about}</p>
      </div>
      <div className="lg:grid lg:min-h-110 lg:grid-cols-[minmax(0,1fr)_21.75rem] lg:overflow-clip lg:rounded-panel lg:border lg:border-line lg:bg-surface lg:shadow-panel">
        <section
          inert={sheet}
          aria-label="Дата и время"
          className="-mx-4 border-y border-line bg-surface p-4 sm:mx-0 sm:rounded-panel sm:border sm:shadow-panel lg:grid lg:grid-cols-[21.75rem_minmax(0,1fr)] lg:rounded-none lg:border-0 lg:p-0 lg:shadow-none lg:*:p-6"
        >
          <DayPicker
            days={days}
            today={today}
            anchor={anchor}
            week={view.week}
            selected={view.day}
            onSelect={selectDay}
            onWeek={(week) => setView({ ...view, week })}
            onLoad={load}
          />
          <div ref={slotsRef} className="border-line lg:border-l [&_button]:scroll-mb-64">
            <div className="mt-5 mb-3 flex flex-wrap items-baseline justify-between gap-x-4 lg:mt-0 lg:min-h-12 lg:flex-col">
              <h2 ref={headingRef} tabIndex={-1} className="outline-none first-letter:uppercase">
                {formatLongDay(view.day)}
              </h2>
              <span className="text-sm text-ink-muted">
                {formatTimezone(timezone, new Date(day?.slots[0].startsAt ?? view.day))}
              </span>
            </div>
            {waiting && (
              <>
                <p role="status" className="sr-only">
                  Загружаем свободное время
                </p>
                <SlotGrid aria-hidden="true">
                  {Array.from({ length: 9 }, (_, index) => (
                    <SlotCellSkeleton key={index} />
                  ))}
                </SlotGrid>
              </>
            )}
            {!waiting && !free && (
              <div className="mb-5 grid justify-items-start gap-3 rounded-control bg-sunken p-4">
                <p>
                  <strong className="font-semibold">{closedText}</strong>{" "}
                  {nearest
                    ? `Ближайшее свободное время: ${formatDayMonth(nearest)}.`
                    : "Загляните позже: свободное время появится, если кто-то отменит запись."}
                </p>
                {nearest && (
                  <Button small onClick={() => showDay(nearest)}>
                    Показать {formatDayMonth(nearest)}
                  </Button>
                )}
              </div>
            )}
            {!waiting && day && (
              <SlotGrid>
                {day.slots.map((item) => (
                  <SlotCell
                    key={item.startsAt}
                    time={formatTime(item.startMinute)}
                    capacity={item.capacity}
                    left={item.left}
                    mine={item.mine}
                    mixed={props.mixed}
                    selected={item.startsAt === slot?.startsAt}
                    onSelect={() => {
                      reset();
                      setSlot(item.startsAt === slot?.startsAt ? null : item);
                    }}
                  />
                ))}
              </SlotGrid>
            )}
          </div>
        </section>
        {sheet && (
          <div aria-hidden="true" onClick={closePanel} className="fixed inset-0 z-10 bg-backdrop" />
        )}
        <BookingPanel
          // Choosing another time starts over but keeps what was typed.
          key={slot?.startsAt}
          slug={slug}
          slot={slot}
          timezone={timezone}
          user={user}
          person={person}
          onPersonChange={(name, value) => setPerson({ ...person, [name]: value })}
          formOpen={formOpen}
          onOpenForm={() => setFormOpen(true)}
          onClose={closePanel}
          onChooseAgain={chooseAgain}
          onRefused={setRefused}
        />
      </div>
    </main>
  );
}
