import { formatTime } from "./dates";
import { pluralizatorFactory } from "./plural";
import type { Schedule } from "./slots";

type NamedCalendar = {
  businessName: string | null;
  owner: { firstName: string; lastName: string };
};

/** What clients see: the business name or the owner's own name. */
export const getCalendarName = ({ businessName, owner }: NamedCalendar) =>
  businessName ?? `${owner.firstName} ${owner.lastName}`;

/** "Индивидуально" or "Группа до 8 человек". */
export const formatCapacity = (capacity: number) =>
  capacity > 1 ? `Группа до ${capacity} человек` : "Индивидуально";

/** One hour as an interval: "18:00–19:00". */
export const formatSlotTime = (startMinute: number) =>
  `${formatTime(startMinute)}–${formatTime(startMinute + 60)}`;

/** Which formats the working hours really have, whatever the usual one is. */
export function getFormats(schedule: Schedule) {
  const own = new Map(
    schedule.slotCapacities.map((slot) => [`${slot.weekday}-${slot.startMinute}`, slot.capacity]),
  );
  const formats = { individual: false, group: false };
  for (const { weekday, startMinute, endMinute } of schedule.workingDays) {
    for (let minute = startMinute; minute < endMinute; minute += 60) {
      const capacity = own.get(`${weekday}-${minute}`) ?? schedule.capacity;
      formats[capacity > 1 ? "group" : "individual"] = true;
    }
  }
  return formats;
}

export function describeFormats({ individual, group }: ReturnType<typeof getFormats>) {
  if (individual && group) return "Индивидуальные и групповые занятия, 60 минут";
  return group ? "Групповые занятия, 60 минут" : "Индивидуальная запись, 60 минут";
}

const pastWords = pluralizatorFactory("прошедшую запись", "прошедшие записи", "прошедших записей");

export const countPast = (count: number) => `${count} ${pastWords(count)}`;
