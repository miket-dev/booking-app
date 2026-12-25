import Link from "next/link";
import { getCurrentUser } from "@/server/session";
import { SiteNav } from "./site-nav";
import { Icon } from "./ui/icon";

export async function SiteHeader() {
  const user = await getCurrentUser();
  // Until the schedule is saved there is nothing to open in the cabinet.
  const role = user ? (user.calendar?.slug ? "admin" : "client") : "guest";

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-x-6 px-4 py-1.5 lg:px-8">
        <Link
          href="/"
          aria-label="Запишись, на главную"
          className="inline-flex min-h-11 items-center gap-2.5 text-lg font-semibold tracking-tight"
        >
          <span className="grid size-6 place-items-center rounded-cell bg-accent text-on-accent">
            <Icon name="check" className="size-4 stroke-3" />
          </span>
          Запишись
        </Link>
        <SiteNav role={role} />
      </div>
    </header>
  );
}
