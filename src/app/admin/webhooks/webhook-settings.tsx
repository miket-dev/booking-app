"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ErrorText } from "@/components/ui/error-text";
import { Field } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { useCopy } from "@/components/use-copy";
import { replaceSecret, saveUrl } from "./actions";

const CONNECTION_ERROR = "Не удалось сохранить. Проверьте связь и попробуйте ещё раз";

const urlErrors = {
  invalid: "Нужен адрес вида https://crm.example/hooks, без порта, логина и IP-адреса",
  blocked: "На этот адрес отправлять нельзя: он ведёт во внутреннюю сеть",
  "not-found": "Не удалось найти такой узел. Проверьте адрес",
};

export function WebhookSettings({ url, secret }: { url: string; secret: string | null }) {
  return (
    <Panel aria-label="Настройки" className="grid gap-6 p-4 sm:p-6">
      <UrlForm url={url} />
      <Secret secret={secret} />
    </Panel>
  );
}

function UrlForm({ url }: { url: string }) {
  const showToast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(url);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const save = () => {
    if (pending) return;
    startTransition(async () => {
      let message: string | undefined;
      try {
        const result = await saveUrl(value);
        if (!result.ok) message = urlErrors[result.code];
      } catch (failure) {
        unstable_rethrow(failure);
        message = CONNECTION_ERROR;
      }
      setError(message);
      if (message) formRef.current?.querySelector("input")?.focus();
      else showToast(value.trim() ? "Адрес сохранён" : "Адрес удалён");
    });
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="grid items-start gap-3 sm:grid-cols-[1fr_auto]"
    >
      <Field
        label="Адрес"
        optional
        type="url"
        inputMode="url"
        autoComplete="off"
        placeholder="https://crm.example/hooks"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(undefined);
        }}
        error={error}
      />
      <div className="grid sm:mt-7.5">
        <Button type="submit" aria-disabled={pending}>
          Сохранить
        </Button>
      </div>
    </form>
  );
}

function Secret({ secret }: { secret: string | null }) {
  const showToast = useToast();
  const copy = useCopy();
  const [visible, setVisible] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  const replace = () => {
    if (pending) return;
    startTransition(async () => {
      try {
        await replaceSecret();
        setConfirming(false);
        showToast("Секрет заменён");
      } catch (failure) {
        unstable_rethrow(failure);
        setError(true);
        // Escape may have closed it while the request was on its way.
        setConfirming(true);
      }
    });
  };

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <h2 className="text-base font-medium">Секрет подписи</h2>
        <p className="text-sm text-ink-muted">
          По нему ваша система проверяет, что запрос отправил этот сервис. Никому его не показывайте.
        </p>
      </div>
      {secret === null ? (
        <ErrorText>Секрет не удалось прочитать, данные не отправляются. Замените его</ErrorText>
      ) : (
        <p className="flex min-h-12 items-center rounded-control border border-line bg-sunken px-4 py-3 wrap-anywhere tabular-nums">
          {visible ? (
            secret
          ) : (
            <>
              <span className="sr-only">Скрыт</span>
              <span aria-hidden="true">{"•".repeat(24)}</span>
            </>
          )}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {secret !== null && (
          <>
            <Button variant="quiet" small onClick={() => setVisible(!visible)}>
              {visible ? "Скрыть" : "Показать"}
            </Button>
            <Button variant="quiet" small onClick={() => copy(secret, "Секрет скопирован")}>
              Скопировать
            </Button>
          </>
        )}
        <Button
          variant="quiet"
          small
          onClick={() => {
            setError(false);
            setConfirming(true);
          }}
        >
          Заменить секрет
        </Button>
      </div>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Заменить секрет?">
        <div className="grid gap-4">
          <p>
            {secret !== null && "Старый сразу перестанет действовать. "}
            Пока вы не укажете новый в своей системе, она не сможет проверить запросы.
          </p>
          {error && <ErrorText role="alert">{CONNECTION_ERROR}</ErrorText>}
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <Button
              variant="quiet"
              aria-disabled={pending}
              onClick={() => !pending && setConfirming(false)}
            >
              Оставить
            </Button>
            <Button aria-disabled={pending} onClick={replace}>
              Заменить
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
