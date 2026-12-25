import { revalidatePath } from "next/cache";
import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { save } from "@/app/admin/schedule/actions";
import { db } from "@/lib/db";
import { getSchedule } from "@/server/schedule";
import { signSession } from "@/server/session";
import { uniquePhone } from "../phone";

const session = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => session.token && { value: session.token } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  session.token = undefined;
  vi.mocked(revalidatePath).mockClear();
});
afterAll(() => db.$disconnect());

const input = {
  timezone: "Asia/Tbilisi",
  capacity: 4,
  workingDays: [{ weekday: 3, startMinute: 600, endMinute: 720 }],
  slotCapacities: [],
};

const createUser = (withCalendar: boolean) =>
  db.user.create({
    data: {
      phone: uniquePhone(),
      firstName: "Ольга",
      lastName: "Ветрова",
      calendar: withCalendar
        ? { create: { timezone: "Europe/Moscow", webhookSecret: "secret" } }
        : undefined,
    },
    include: { calendar: true },
  });

test("only the calendar from the session is changed", async () => {
  const [me, other] = [await createUser(true), await createUser(true)];
  session.token = await signSession(me.id);
  const forged = { ...input, id: other.calendar!.id, calendarId: other.calendar!.id };
  expect(await save(forged, false)).toEqual({ ok: true, first: true });
  expect(await getSchedule(me.calendar!.id)).toEqual(input);
  expect((await getSchedule(other.calendar!.id)).workingDays).toEqual([]);
});

test("a guest and a client without a calendar are sent away", async () => {
  await expect(save(input, true)).rejects.toMatchObject({
    digest: expect.stringContaining(";/login;"),
  });
  session.token = await signSession((await createUser(false)).id);
  await expect(save(input, true)).rejects.toMatchObject({
    digest: expect.stringContaining(";/me;"),
  });
});

test("only an explicit confirmation skips the warning", async () => {
  const me = await createUser(true);
  session.token = await signSession(me.id);
  const allDay = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    weekday,
    startMinute: 0,
    endMinute: 1440,
  }));
  await save({ ...input, workingDays: allDay }, false);
  await db.booking.create({
    data: {
      calendarId: me.calendar!.id,
      clientId: me.id,
      firstName: "Анна",
      lastName: "Лаврова",
      startsAt: new Date(Math.ceil(Date.now() / 86_400_000) * 86_400_000 + 7 * 86_400_000),
    },
  });
  // 00:00 UTC is 04:00 in Tbilisi, outside the new hours on any day.
  expect(await save(input, false)).toMatchObject({ code: "affected" });
  expect(await save(input, "true" as never)).toMatchObject({ code: "affected" });
  expect(revalidatePath).toHaveBeenCalledTimes(1);
  expect(await save(input, true)).toMatchObject({ ok: true });
  expect(revalidatePath).toHaveBeenCalledTimes(2);
});

test("wrong data changes nothing", async () => {
  const me = await createUser(true);
  session.token = await signSession(me.id);
  for (const wrong of [null, "x", {}, { ...input, workingDays: [] }]) {
    expect(await save(wrong, true)).toMatchObject({ ok: false, code: "invalid" });
  }
  expect((await getSchedule(me.calendar!.id)).workingDays).toEqual([]);
});
