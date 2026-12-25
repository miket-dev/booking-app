import type { FieldErrors } from "@/lib/validation";
import { cx } from "@/lib/cx";
import { Field } from "./ui/field";

type PersonFieldsProps = { values: Record<string, string>; errors: FieldErrors; narrow?: boolean };

/** Name and phone, the same for an administrator and a client. */
export function PersonFields({ values, errors, narrow }: PersonFieldsProps) {
  return (
    <>
      <div className={cx("grid items-start gap-4 sm:grid-cols-2", narrow && "lg:grid-cols-1")}>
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
    </>
  );
}
