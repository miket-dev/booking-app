"use client";

import { PersonFields } from "@/components/person-fields";
import { Field } from "@/components/ui/field";
import { register } from "../actions";
import { CodeForm } from "@/components/code-form";

export function RegisterForm({ initialValues }: { initialValues?: Record<string, string> }) {
  return (
    <CodeForm
      action={register}
      initialValues={initialValues}
      heading={{
        title: "Расскажите о себе",
        description: "Имя или название увидят клиенты в календаре.",
      }}
      renderFields={({ values, errors }) => (
        <>
          <PersonFields values={values} errors={errors} />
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
