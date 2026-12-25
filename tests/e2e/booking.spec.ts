import { expect, test, type Browser, type Page } from "@playwright/test";

type Person = { firstName: string; lastName: string; phone: string };

// Every run starts with an empty database, so the numbers may stay the same.
const ADMIN = { firstName: "Ольга", lastName: "Ветрова", phone: "+7 900 000-01-01" };
const ANNA = { firstName: "Анна", lastName: "Лаврова", phone: "8 900 000 01 02" };
const IGOR = { firstName: "Игорь", lastName: "Дым", phone: "9000000103" };
const LATE = { firstName: "Мария", lastName: "Котова", phone: "+79000000104" };

const PHONE_SCREEN = { width: 375, height: 760 };

/** Next month, so that today's hours running out never matters. */
function getNextMonth() {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 2));
  return month.toISOString().slice(0, 7);
}

async function fillPerson(page: Page, person: Person) {
  await page.getByLabel("Имя").fill(person.firstName);
  await page.getByLabel("Фамилия").fill(person.lastName);
  await page.getByLabel("Телефон").fill(person.phone);
  await page.getByRole("button", { name: "Получить код" }).click();
}

// The form is sent as soon as the fourth digit is typed.
const enterCode = (page: Page, code: string) => page.getByLabel("Код из 4 цифр").fill(code);

async function register(page: Page, person: Person) {
  await page.goto("/");
  await page.getByRole("link", { name: "Создать расписание" }).first().click();
  await fillPerson(page, person);
  await enterCode(page, "0000");
  await expect(page.getByRole("heading", { name: "Когда к вам можно записаться?" })).toBeVisible();
}

async function saveSchedule(page: Page) {
  await page.getByRole("button", { name: "Сохранить и получить ссылку" }).click();
  await expect(page.getByRole("heading", { name: "Ссылка готова" })).toBeVisible();
  return page.getByText(/\/c\/[a-z0-9-]+$/).innerText();
}

/** A client with a phone, who has just opened the link. */
async function openCalendar(browser: Browser, link: string) {
  const page = await (await browser.newContext({ viewport: PHONE_SCREEN })).newPage();
  await page.goto(`${link}?date=${getNextMonth()}`);
  return page;
}

async function book(page: Page, person: Person) {
  await page.getByRole("button", { name: /^12:00, (свободно|осталось)/ }).click();
  await page.getByRole("button", { name: "Записаться" }).click();
  await fillPerson(page, person);
  await enterCode(page, "0000");
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();
}

test("from registration to a cancelled booking", async ({ page, browser }) => {
  await register(page, ADMIN);
  await page.getByRole("radio", { name: /^Групповой/ }).check();
  const capacity = page.getByRole("group", { name: "Максимум участников" });
  while ((await capacity.getByRole("status").innerText()) !== "2") {
    await capacity.getByRole("button", { name: "Меньше" }).click();
  }
  const link = await saveSchedule(page);

  const anna = await openCalendar(browser, link);
  await book(anna, ANNA);
  const igor = await openCalendar(browser, link);
  await expect(igor.getByRole("button", { name: "12:00, осталось 1 место" })).toBeVisible();
  await book(igor, IGOR);

  const late = await openCalendar(browser, link);
  await expect(late.getByRole("button", { name: "12:00, занято" })).toBeDisabled();

  await anna.getByRole("link", { name: "Мои записи" }).last().click();
  await anna.getByRole("button", { name: /^Отменить запись/ }).click();
  await anna.getByRole("dialog").getByRole("button", { name: "Отменить запись" }).click();
  await expect(anna.getByText("Предстоящих записей нет")).toBeVisible();

  await late.reload();
  await book(late, LATE);

  await page.goto("/admin");
  await page.getByText("2 из 2").click();
  await expect(page.getByText("Игорь Дым")).toBeVisible();
  await expect(page.getByText("Мария Котова")).toBeVisible();
  const cancelled = page.getByRole("region", { name: "Отменили клиенты" });
  await expect(cancelled.getByRole("listitem")).toHaveCount(1);
  await expect(cancelled.getByText("Анна Лаврова")).toBeVisible();

  await page.getByRole("link", { name: "Webhook" }).click();
  await expect(page.getByRole("heading", { name: "Webhook" })).toBeVisible();
  // The page does not refresh itself, and the last event may still be on its way.
  await expect(async () => {
    await page.reload();
    await expect(page.getByText("Доставлено, 200")).toHaveCount(3, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
});

test("a wrong code opens nothing", async ({ page, browser }) => {
  await page.goto("/register");
  await fillPerson(page, { ...ADMIN, phone: "+7 900 000-02-01" });
  await enterCode(page, "1234");
  await expect(page.getByText("Код не подошёл")).toBeVisible();
  await enterCode(page, "0000");
  const link = await saveSchedule(page);

  const guest = await openCalendar(browser, link);
  await guest.getByRole("button", { name: /^12:00/ }).click();
  await guest.getByRole("button", { name: "Записаться" }).click();
  await fillPerson(guest, { ...ANNA, phone: "+7 900 000-02-02" });
  await enterCode(guest, "9999");
  await expect(guest.getByText("Код не подошёл")).toBeVisible();

  // Neither signed in nor booked.
  await guest.goto("/me");
  await expect(guest.getByRole("heading", { name: "Вход" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByText("Записей пока нет")).toBeVisible();
});
