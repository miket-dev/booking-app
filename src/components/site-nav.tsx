"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/(auth)/actions";
import { cx } from "@/lib/cx";

const itemClass = "inline-flex min-h-11 items-center border-y-2 border-transparent hover:text-ink";

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const current = usePathname() === href;
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cx(itemClass, current ? "border-b-accent text-ink" : "text-ink-muted")}
    >
      {children}
    </Link>
  );
}

export function SiteNav({ role }: { role: "guest" | "client" | "admin" }) {
  const pathname = usePathname();
  // The home page has its own login button.
  if (role === "guest" && pathname === "/") return null;

  return (
    <>
      {role === "admin" && (
        // On a phone the cabinet menu takes its own row under the logo.
        <nav aria-label="Кабинет" className="order-1 flex w-full flex-wrap gap-x-6 lg:order-none lg:ml-auto lg:w-auto">
          <NavLink href="/admin">Записи</NavLink>
          <NavLink href="/admin/schedule">Расписание</NavLink>
          <NavLink href="/admin/webhooks">Webhook</NavLink>
        </nav>
      )}
      <nav aria-label="Основное меню" className="flex flex-wrap gap-x-6">
        {role === "guest" ? (
          <NavLink href="/login">Войти</NavLink>
        ) : (
          <>
            <NavLink href="/me">Мои записи</NavLink>
            <form action={logout}>
              <button type="submit" className={cx(itemClass, "text-ink-muted")}>
                Выйти
              </button>
            </form>
          </>
        )}
      </nav>
    </>
  );
}
