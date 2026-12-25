import { afterAll, expect, test } from "vitest";
import { db } from "@/lib/db";
import type { Registration } from "@/lib/validation";
import { findUserByPhone, registerAdmin, verifyCode } from "@/server/auth";
import { decrypt } from "@/server/secret-box";
import { uniquePhone } from "../phone";

afterAll(() => db.$disconnect());

const createInput = (overrides: Partial<Registration> = {}): Registration => ({
  phone: uniquePhone(),
  firstName: "Ольга",
  lastName: "Ветрова",
  businessName: "Тихий час",
  timezone: "Europe/Moscow",
  ...overrides,
});

const load = (phone: string) =>
  db.user.findUniqueOrThrow({ where: { phone }, include: { calendar: true } });

test("only the test code is accepted", async () => {
  const phone = uniquePhone();
  expect(await verifyCode(phone, "0000")).toBe(true);
  for (const code of ["", "000", "1111", "00000", " 0000"]) {
    expect(await verifyCode(phone, code)).toBe(false);
  }
});

test("registration creates a user with a calendar and its own secret", async () => {
  const first = createInput();
  const second = createInput({ businessName: null });
  expect(await registerAdmin(first)).toBe((await load(first.phone)).id);
  await registerAdmin(second);

  const [{ calendar }, other] = [await load(first.phone), await load(second.phone)];
  expect(calendar).toMatchObject({ businessName: "Тихий час", timezone: "Europe/Moscow", slug: null });
  expect(decrypt(calendar!.webhookSecret)).toMatch(/^[0-9a-f]{64}$/);
  expect(other.calendar!.businessName).toBeNull();
  expect(decrypt(other.calendar!.webhookSecret)).not.toBe(decrypt(calendar!.webhookSecret));
});

test("an existing administrator is returned unchanged", async () => {
  const input = createInput();
  const id = await registerAdmin(input);
  const before = await load(input.phone);
  const again = { ...input, firstName: "Анна", businessName: "Другое", timezone: "Asia/Tbilisi" };
  expect(await registerAdmin(again)).toBe(id);
  expect(await load(input.phone)).toEqual(before);
});

test("a client gets a calendar and keeps the same id", async () => {
  const input = createInput();
  const client = await db.user.create({
    data: { phone: input.phone, firstName: "Оля", lastName: "В" },
  });
  expect(await registerAdmin(input)).toBe(client.id);
  const user = await load(input.phone);
  expect(user.firstName).toBe("Ольга");
  expect(user.calendar!.businessName).toBe("Тихий час");
});

test.each([false, true])("simultaneous requests agree, existing client: %s", async (isClient) => {
  const input = createInput();
  if (isClient) {
    await db.user.create({ data: { phone: input.phone, firstName: "Оля", lastName: "В" } });
  }
  const ids = await Promise.all(Array.from({ length: 5 }, () => registerAdmin(input)));
  expect(new Set(ids).size).toBe(1);
  expect(await db.calendar.count({ where: { ownerId: ids[0] } })).toBe(1);
});

test("looking up an unknown number creates nothing", async () => {
  const phone = uniquePhone();
  expect(await findUserByPhone(phone)).toBeNull();
  expect(await db.user.count({ where: { phone } })).toBe(0);
});
