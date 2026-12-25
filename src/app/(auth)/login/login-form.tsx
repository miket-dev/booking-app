"use client";

import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { login } from "../actions";
import { AuthForm } from "../auth-form";

export function LoginForm() {
  return (
    <AuthForm
      action={login}
      title="Вход по номеру телефона"
      description="Для тех, кто ведёт расписание, и для тех, кто записывается."
      renderFields={({ values, errors }) => (
        <Field
          label="Телефон"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="+7 900 000-00-00"
          defaultValue={values.phone}
          error={errors.phone}
        />
      )}
      footer={
        <p>
          Ещё нет расписания?{" "}
          <Link
            href="/register"
            className="inline-flex min-h-11 items-center text-accent underline underline-offset-4"
          >
            Создать
          </Link>
        </p>
      }
      renderUnknown={(retry) => (
        <div className="grid gap-4">
          <h1>По этому номеру ничего нет</h1>
          <p>
            Чтобы записаться к кому-то, откройте присланную вам ссылку. Чтобы принимать записи,
            создайте своё расписание.
          </p>
          <ButtonLink href="/register">Создать расписание</ButtonLink>
          <Button variant="quiet" onClick={retry}>
            Ввести другой номер
          </Button>
        </div>
      )}
    />
  );
}
