"use client";

import { Field } from "@/components/ui/field";
import { register } from "../actions";
import { AuthForm } from "../auth-form";

export function RegisterForm({ initialValues }: { initialValues?: Record<string, string> }) {
  return (
    <AuthForm
      action={register}
      initialValues={initialValues}
      title="Расскажите о себе"
      description="Имя или название увидят клиенты в календаре."
      renderFields={({ values, errors }) => (
        <>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field
              label="Имя"
              name="firstName"
              autoComplete="given-name"
              defaultValue={values.firstName}
              error={errors.firstName}
            />
            <Field
              label="Фамилия"
              name="lastName"
              autoComplete="family-name"
              defaultValue={values.lastName}
              error={errors.lastName}
            />
          </div>
          <Field
            label="Телефон"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+7 900 000-00-00"
            defaultValue={values.phone}
            error={errors.phone}
          />
          <Field
            label="Название бизнеса"
            name="businessName"
            optional
            autoComplete="organization"
            defaultValue={values.businessName}
            error={errors.businessName}
          />
        </>
      )}
    />
  );
}
