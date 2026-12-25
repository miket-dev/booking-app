import { expect, test } from "vitest";
import {
  applyToWorkingDays,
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

test("applying to working days copies hours and formats, days off stay as they are", () => {
  const before = { ...toDraft(saved), lastDay: TUESDAY };
  const draft = applyToWorkingDays(before);
  const { workingDays, slotCapacities } = toSchedule(draft);
  expect(workingDays).toEqual(
    [2, 7].map((weekday) => ({ weekday, startMinute: 720, endMinute: 1260 })),
  );
  expect(slotCapacities).toHaveLength(6);
  expect(draft.days[0]).toEqual(before.days[0]);
});

test("a day that was turned off is not the source", () => {
  const draft = changeDay(toDraft(saved), TUESDAY, { on: false });
  expect(getSourceDay(draft)).toBe(6);
});

test("switching a day on does not make it the source", () => {
  const edited = changeDay(toDraft(empty), 0, { from: 12, to: 21, own: { 12: 5 } });
  const draft = applyToWorkingDays(changeDay(edited, 5, { on: true }));
  expect(draft.days[0]).toMatchObject({ from: 12, to: 21, own: { 12: 5 } });
  expect(draft.days[5]).toEqual(draft.days[0]);
});
