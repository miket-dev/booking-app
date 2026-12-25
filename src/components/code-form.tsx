"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { CodeInput } from "@/components/ui/code-input";
import { ErrorText } from "@/components/ui/error-text";
import { getTypedValues, type CodeFormState } from "@/lib/code-form-state";

type CodeFormProps = {
  action: (previous: CodeFormState, formData: FormData) => Promise<CodeFormState>;
  initialValues?: Record<string, string>;
  // Without it the page has its own heading.
  heading?: { title: string; description: string };
  confirmLabel?: string;
  // Shown below the first step only.
  footer?: React.ReactNode;
  renderFields: (state: CodeFormState) => React.ReactNode;
  renderStopped?: (reason: string, retry: () => void) => React.ReactNode;
};

/** Two steps shared by registration, login and booking: the fields, then the code. */
export function CodeForm(props: CodeFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const stoppedRef = useRef<HTMLDivElement>(null);
  const [state, dispatch, pending] = useActionState(
    async (previous: CodeFormState, payload: FormData | "edit"): Promise<CodeFormState> => {
      if (payload === "edit") return { ...previous, step: "form", errors: {} };
      payload.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
      try {
        return await props.action(previous, payload);
      } catch (error) {
        // A successful action ends with a redirect, which is also thrown.
        unstable_rethrow(error);
        return {
          ...previous,
          values: getTypedValues(payload),
          errors: { form: "Не удалось отправить. Проверьте связь и попробуйте ещё раз" },
          attempt: previous.attempt + 1,
        };
      }
    },
    { step: "form", values: props.initialValues ?? {}, errors: {}, attempt: 0 },
  );
  const edit = () => startTransition(() => dispatch("edit"));
  const formError = state.errors.form && <ErrorText role="alert">{state.errors.form}</ErrorText>;

  useEffect(() => {
    // The previous step is gone together with its focus; the code input focuses itself.
    if (state.step === "stopped") stoppedRef.current?.focus();
    if (state.step !== "form" || state.attempt === 0) return;
    const form = formRef.current;
    const invalid = form?.querySelector<HTMLElement>("[aria-invalid=true]");
    (invalid ?? form?.querySelector<HTMLElement>("[name=phone]"))?.focus();
  }, [state]);

  if (state.step === "stopped") {
    return (
      <div ref={stoppedRef} tabIndex={-1} className="outline-none">
        {props.renderStopped?.(state.reason ?? "", edit)}
      </div>
    );
  }

  if (state.step === "form") {
    return (
      <div className="grid gap-6">
        {props.heading && (
          <div className="grid gap-4">
            <h1>{props.heading.title}</h1>
            <p className="text-ink-muted">{props.heading.description}</p>
          </div>
        )}
        <form key="form" ref={formRef} action={dispatch} noValidate className="grid gap-4">
          {props.renderFields(state)}
          {formError}
          <Button type="submit" wide disabled={pending}>
            Получить код
          </Button>
        </form>
        {props.footer}
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      {props.heading && <h1>Подтвердите номер</h1>}
      <form key="code" action={dispatch} noValidate className="grid gap-4">
        {Object.entries(state.values).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <p>
          Код отправлен на <span className="whitespace-nowrap tabular-nums">{state.phone}</span>.{" "}
          <LinkButton onClick={edit}>Изменить номер</LinkButton>
        </p>
        <CodeInput key={state.attempt} name="code" error={state.errors.code} />
        {formError}
        <Button type="submit" wide disabled={pending}>
          {props.confirmLabel ?? "Подтвердить"}
        </Button>
      </form>
    </div>
  );
}
