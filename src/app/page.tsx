import { connection } from "next/server";
import { ExampleCalendar } from "@/components/example-calendar";
import { ButtonLink } from "@/components/ui/button";
import { localDate } from "@/lib/slots";
import { getCurrentUser } from "@/server/session";

export default async function HomePage() {
  // The example starts from today, so the page must not be frozen at build time.
  await connection();
  const user = await getCurrentUser();
  const today = localDate(new Date(), "Europe/Moscow");

  return (
    <main className="mx-auto grid max-w-page gap-8 px-4 pt-4 pb-18 lg:grid-cols-[minmax(0,1fr)_30rem] lg:items-center lg:gap-18 lg:px-8 lg:pt-18">
      <div>
        <h1 className="text-3xl leading-[1.08] tracking-[-0.025em]">
          Клиенты сами выбирают свободное время
        </h1>
        <p className="mt-4 max-w-[34ch] text-lg">
          Настройте расписание за пару минут и отправьте ссылку. Клиенты запишутся с телефона, без
          пароля и приложения.
        </p>
        <div className="mt-6 grid gap-3 sm:flex">
          {user?.calendar ? (
            <ButtonLink href="/admin">Открыть кабинет</ButtonLink>
          ) : (
            <>
              <ButtonLink href="/register">Создать расписание</ButtonLink>
              <ButtonLink href={user ? "/me" : "/login"} variant="quiet">
                {user ? "Мои записи" : "Войти"}
              </ButtonLink>
            </>
          )}
        </div>
      </div>
      <ExampleCalendar today={today} />
    </main>
  );
}
