import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { encrypt } from "@/server/secret-box";
import { generateSlots, localDate, type Schedule } from "@/lib/slots";
import { uniquePhone } from "./phone";

export const TIMEZONE = "Europe/Moscow";
const DAY_MS = 86_400_000;
const person = { firstName: "Анна", lastName: "Лаврова" };

export const everyDay = (startHour: number, endHour: number) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    startMinute: startHour * 60,
    endMinute: endHour * 60,
  }));

/** Three places at 10, 11, 12 and 13 o'clock every day. */
export const createSchedule = (overrides: Partial<Schedule> = {}): Schedule => ({
  timezone: TIMEZONE,
  capacity: 3,
  workingDays: everyDay(10, 14),
  slotCapacities: [],
  ...overrides,
});

/** Without a schedule it is a calendar right after registration. */
export async function createCalendar(
  schedule?: Schedule | null,
  businessName: string | null = randomUUID(),
) {
  const { workingDays = [], slotCapacities = [], ...rest } = schedule ?? { timezone: TIMEZONE };
  return db.calendar.create({
    data: {
      ...rest,
      businessName,
      slug: schedule ? randomUUID() : null,
      webhookSecret: encrypt("secret"),
      workingDays: { create: workingDays },
      slotCapacities: { create: slotCapacities },
      owner: { create: { firstName: "Ольга", lastName: "Ветрова", phone: uniquePhone() } },
    },
  });
}

export const createClient = () => db.user.create({ data: { ...person, phone: uniquePhone() } });

/** Writes bookings directly, without any checks. */
export async function addBookings(
  calendarId: string,
  startsAt: Date,
  count = 1,
  status: "ACTIVE" | "CANCELLED" = "ACTIVE",
) {
  const add = async () => {
    const { id: clientId } = await createClient();
    return db.booking.create({ data: { ...person, calendarId, clientId, startsAt, status } });
  };
  return Promise.all(Array.from({ length: count }, add));
}

/** The slot at this hour a week from now, with its weekday. */
export function futureSlot(hour: number) {
  const now = new Date();
  const from = localDate(new Date(now.getTime() + 7 * DAY_MS), TIMEZONE);
  const slot = generateSlots(createSchedule(), now, from, 1).find(
    ({ startMinute }) => startMinute === hour * 60,
  )!;
  return { ...slot, weekday: new Date(slot.date).getUTCDay() || 7 };
}

export const daysLater = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);
