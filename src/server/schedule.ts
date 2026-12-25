import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { slotAt, toLocal, type Schedule } from "@/lib/slots";
import { pickFreeSlug, toSlug } from "@/lib/slug";
import { withCalendarLock, type Busy } from "./calendar-lock";

export const scheduleSelect = {
  timezone: true,
  capacity: true,
  workingDays: { select: { weekday: true, startMinute: true, endMinute: true } },
  slotCapacities: { select: { weekday: true, startMinute: true, capacity: true } },
} satisfies Prisma.CalendarSelect;

export function getSchedule(calendarId: string): Promise<Schedule> {
  return db.calendar.findUniqueOrThrow({ where: { id: calendarId }, select: scheduleSelect });
}

export type AffectedSlot = {
  date: string;
  startMinute: number;
  bookings: number;
  // Zero when the slot is no longer in the schedule.
  capacity: number;
};

export type SaveResult =
  | { ok: true; first: boolean }
  | { ok: false; code: "affected"; slots: AffectedSlot[] }
  | Busy;

// Future slots that this very change leaves with more bookings than places.
async function findAffectedSlots(
  tx: Prisma.TransactionClient,
  calendarId: string,
  before: Schedule,
  after: Schedule,
): Promise<AffectedSlot[]> {
  const booked = await tx.booking.groupBy({
    by: ["startsAt"],
    where: { calendarId, status: "ACTIVE", startsAt: { gt: new Date() } },
    _count: true,
    orderBy: { startsAt: "asc" },
  });
  return booked.flatMap(({ startsAt, _count: bookings }) => {
    const capacity = slotAt(after, startsAt)?.capacity ?? 0;
    const previous = slotAt(before, startsAt)?.capacity ?? 0;
    if (capacity >= previous || bookings <= capacity) return [];
    const { date, minute } = toLocal(startsAt, before.timezone);
    return [{ date, startMinute: minute, bookings, capacity }];
  });
}

async function createSlug(tx: Prisma.TransactionClient, name: string) {
  const base = toSlug(name);
  const similar = await tx.calendar.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  return pickFreeSlug(base, new Set(similar.map((calendar) => calendar.slug!)));
}

/** Never cancels bookings: with `confirmed` they stay even if they no longer fit. */
export async function saveSchedule(
  calendarId: string,
  schedule: Schedule,
  confirmed: boolean,
): Promise<SaveResult> {
  try {
    return await withCalendarLock(calendarId, async (tx) => {
      const current = await tx.calendar.findUniqueOrThrow({
        where: { id: calendarId },
        select: { ...scheduleSelect, slug: true, businessName: true, owner: true },
      });
      if (!confirmed) {
        const slots = await findAffectedSlots(tx, calendarId, current, schedule);
        if (slots.length > 0) return { ok: false, code: "affected", slots };
      }

      const { owner, businessName } = current;
      const name = businessName ?? `${owner.firstName} ${owner.lastName}`;
      await tx.workingDay.deleteMany({ where: { calendarId } });
      await tx.slotCapacity.deleteMany({ where: { calendarId } });
      await tx.calendar.update({
        where: { id: calendarId },
        data: {
          timezone: schedule.timezone,
          capacity: schedule.capacity,
          // The link never changes: clients may already have it.
          slug: current.slug ?? (await createSlug(tx, name)),
          workingDays: { createMany: { data: schedule.workingDays } },
          slotCapacities: { createMany: { data: schedule.slotCapacities } },
        },
      });
      return { ok: true, first: !current.slug };
    });
  } catch (error) {
    // Another calendar took the same link at this moment: the next try sees it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return saveSchedule(calendarId, schedule, confirmed);
    }
    throw error;
  }
}
