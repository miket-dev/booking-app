"use client";

import { Button, ButtonLink, TextLink } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { login } from "../actions";
import { CodeForm } from "@/components/code-form";

export function LoginForm() {
  return (
    <CodeForm
      action={login}
      heading={{
        title: "Вход по номеру телефона",
        description: "Для тех, кто ведёт расписание, и для тех, кто записывается.",
      }}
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
          Ещё нет расписания? <TextLink href="/register">Создать</TextLink>
        </p>
      }
      renderStopped={(_reason, retry) => (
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
