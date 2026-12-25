import { afterAll, beforeEach, expect, test, vi } from "vitest";
import { login, register } from "@/app/(auth)/actions";
import type { CodeFormState } from "@/lib/code-form-state";
import { db } from "@/lib/db";
import { readSession } from "@/server/session";
import { uniquePhone } from "../phone";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: (name: string, value: string) => jar.set(name, value) }),
}));

beforeEach(() => jar.clear());
afterAll(() => db.$disconnect());

const START: CodeFormState = { step: "form", values: {}, errors: {}, attempt: 0 };

function createForm(fields: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

const person = (phone: string) => ({ firstName: "Ольга", lastName: "Ветрова", phone });

// redirect() works by throwing an error with the address in its digest.
const redirectsTo = (path: string) => ({ digest: expect.stringContaining(`;${path};`) });

test("registration needs the right code", async () => {
  const phone = uniquePhone();
  const first = await register(START, createForm(person(phone)));
  expect(first).toMatchObject({ step: "code", errors: {}, attempt: 1 });

  for (const code of ["", "12", "1234"]) {
    const state = await register(first, createForm({ ...person(phone), code }));
    expect(state.step).toBe("code");
    expect(state.errors.code).toBeTruthy();
    expect(state.values).toEqual(person(phone));
  }
  expect(await db.user.count({ where: { phone } })).toBe(0);
  expect(jar.size).toBe(0);

  const done = register(first, createForm({ ...person(phone), code: "0000" }));
  await expect(done).rejects.toMatchObject(redirectsTo("/admin"));
  const user = await db.user.findUniqueOrThrow({ where: { phone } });
  expect(await readSession(jar.get("session")!)).toBe(user.id);
});

test("a right code does not skip the field checks", async () => {
  const phone = uniquePhone();
  const state = await register(START, createForm({ phone, code: "0000" }));
  expect(state.step).toBe("form");
  expect(Object.keys(state.errors)).toEqual(["firstName", "lastName"]);
  expect(await db.user.count({ where: { phone } })).toBe(0);
});

test("a known and an unknown number look the same before the code", async () => {
  const [known, unknown] = [uniquePhone(), uniquePhone()];
  await db.user.create({ data: person(known) });
  const answers = await Promise.all(
    [known, unknown].flatMap((phone) => [
      login(START, createForm({ phone })),
      login(START, createForm({ phone, code: "1111" })),
    ]),
  );
  const shape = answers.map(({ step, errors }) => ({ step, errors }));
  expect(shape.slice(0, 2)).toEqual(shape.slice(2));
  expect(jar.size).toBe(0);
});

test("login opens the cabinet of the right kind", async () => {
  const phone = uniquePhone();
  const user = await db.user.create({ data: person(phone) });
  const form = () => createForm({ phone, code: "0000" });
  await expect(login(START, form())).rejects.toMatchObject(redirectsTo("/me"));

  await db.calendar.create({
    data: { ownerId: user.id, timezone: "Europe/Moscow", webhookSecret: "secret" },
  });
  await expect(login(START, form())).rejects.toMatchObject(redirectsTo("/admin"));
  expect(await readSession(jar.get("session")!)).toBe(user.id);
});

test("an unknown number gets no user and no session", async () => {
  const phone = uniquePhone();
  const state = await login(START, createForm({ phone, code: "0000" }));
  expect(state.step).toBe("stopped");
  expect(await db.user.count({ where: { phone } })).toBe(0);
  expect(jar.size).toBe(0);
});
