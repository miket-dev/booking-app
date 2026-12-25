import { expect, test } from "vitest";
import {
  applyToAllDays,
  capacityAt,
  changeDay,
  describeOwnHours,
  getSourceDay,
  setCapacity,
  toDraft,
  toSchedule,
} from "@/app/admin/schedule/draft";
import type { Schedule } from "@/lib/slots";

const saved: Schedule = {
  timezone: "Asia/Tbilisi",
  capacity: 8,
  workingDays: [
    { weekday: 2, startMinute: 720, endMinute: 1260 },
    { weekday: 7, startMinute: 0, endMinute: 1440 },
  ],
  slotCapacities: [
    { weekday: 2, startMinute: 720, capacity: 1 },
    { weekday: 2, startMinute: 780, capacity: 1 },
    { weekday: 2, startMinute: 960, capacity: 3 },
  ],
};
const empty: Schedule = { timezone: "Europe/Moscow", capacity: 1, workingDays: [], slotCapacities: [] };
const TUESDAY = 1;

test("a saved schedule survives the editor unchanged", () => {
  expect(toSchedule(toDraft(saved))).toEqual(saved);
});

test("a new calendar starts with a common week and a group of 8 in reserve", () => {
  const draft = toDraft(empty);
  const { workingDays, capacity } = toSchedule(draft);
  expect(workingDays.map((day) => day.weekday)).toEqual([1, 2, 3, 4, 5]);
  expect(workingDays[0]).toMatchObject({ startMinute: 600, endMinute: 1140 });
  expect(capacity).toBe(1);
  expect(toSchedule({ ...draft, group: true }).capacity).toBe(8);
});

test("hours with their own format are described together", () => {
  expect(describeOwnHours(toDraft(saved), TUESDAY)).toBe(
    "Индивидуально: 12:00–14:00. Группа до 3: 16:00–17:00",
  );
  expect(describeOwnHours(toDraft(saved), 6)).toBe("");
});

test("the usual number of places removes the own setting, and it follows the usual one again", () => {
  const draft = setCapacity(toDraft(saved), TUESDAY, [12, 13], 8);
  expect(draft.days[TUESDAY].own).toEqual({ 16: 3 });
  expect(capacityAt({ ...draft, groupSize: 5 }, TUESDAY, 12)).toBe(5);
  expect(draft.lastDay).toBe(TUESDAY);
});

test("a later start pushes the end", () => {
  const draft = changeDay(toDraft(saved), TUESDAY, { from: 23 });
  expect(draft.days[TUESDAY]).toMatchObject({ from: 23, to: 24 });
  // Limits outside the new hours are not sent.
  expect(toSchedule(draft).slotCapacities).toEqual([]);
});

test("applying to all days copies hours and formats, days off included", () => {
  const draft = applyToAllDays({ ...toDraft(saved), lastDay: TUESDAY });
  const { workingDays, slotCapacities } = toSchedule(draft);
  expect(workingDays).toHaveLength(7);
  expect(workingDays.every((day) => day.startMinute === 720 && day.endMinute === 1260)).toBe(true);
  expect(slotCapacities).toHaveLength(21);
});

test("a day that was turned off is not the source", () => {
  const draft = changeDay(toDraft(saved), TUESDAY, { on: false });
  expect(getSourceDay(draft)).toBe(6);
  expect(getSourceDay(changeDay(draft, 6, { on: false }))).toBe(6);
});
