"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BellIcon, BoardIcon, ChartIcon, GearIcon, PlusIcon, ShieldIcon, TeamIcon, TicketIcon } from "./icons";

type Item = { href: string; label: string; icon: (p: { className?: string }) => React.ReactNode; staff?: boolean; admin?: boolean };

const ITEMS: Item[] = [
  { href: "/tickets", label: "Tickets", icon: TicketIcon },
  { href: "/projects", label: "Projects", icon: BoardIcon },
  { href: "/team", label: "Team", icon: TeamIcon, staff: true },
  { href: "/reports", label: "Reports", icon: ChartIcon, staff: true },
  { href: "/admin", label: "Admin", icon: ShieldIcon, admin: true },
  { href: "/settings", label: "Settings", icon: GearIcon },
];

type Props = { role: string; unread: number; userName: string; signOut: React.ReactNode };

function visible(role: string) {
  return ITEMS.filter((i) => (!i.staff || role !== "REQUESTER") && (!i.admin || role === "ADMIN"));
}

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="absolute -top-1 -right-1.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[11px] leading-[18px] font-semibold text-white ring-2 ring-background">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Desktop: translucent top bar with section links. Mobile: compact top bar + bottom tab bar. */
export function AppNav({ role, unread, userName, signOut }: Props) {
  const path = usePathname();
  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  const items = visible(role);
  // The tab bar fits five items; Admin lives in Settings' row on phones.
  const tabs = items.filter((i) => i.href !== "/admin").slice(0, 5);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-separator/60 bg-background/75 backdrop-blur-xl backdrop-saturate-150 supports-[not(backdrop-filter:blur(0))]:bg-background">
        <nav className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4">
          <Link href="/tickets" className="mr-3 flex items-center gap-2 text-[17px] font-semibold tracking-tight">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="" width={26} height={26} className="rounded-[7px]" />
            Triago
          </Link>
          <div className="hidden items-center gap-0.5 md:flex">
            {items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                  active(i.href) ? "bg-surface text-foreground shadow-[var(--shadow-card)]" : "text-muted hover:text-foreground"
                }`}
              >
                {i.label}
              </Link>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/notifications"
              className={`relative rounded-full p-2 ${active("/notifications") ? "text-accent" : "text-muted hover:text-foreground"}`}
              aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            >
              <BellIcon />
              <Badge count={unread} />
            </Link>
            <Link href="/account" className="hidden max-w-36 truncate rounded-lg px-2 py-1.5 text-sm text-muted hover:text-foreground lg:block">
              {userName}
            </Link>
            <div className="hidden md:block">{signOut}</div>
            <Link href="/tickets/new" className="btn btn-primary !rounded-full !px-3 md:!px-4" aria-label="New ticket">
              <PlusIcon className="h-[18px] w-[18px]" />
              <span className="hidden sm:inline">New ticket</span>
            </Link>
          </div>
        </nav>
      </header>

      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-separator/60 bg-background/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
      >
        <ul className="mx-auto flex max-w-md justify-around">
          {tabs.map((i) => {
            const on = active(i.href);
            const Icon = i.icon;
            return (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex min-w-16 flex-col items-center gap-0.5 px-2 pt-2 pb-1.5 text-[10.5px] font-medium active:scale-95 ${on ? "text-accent" : "text-muted"}`}
                >
                  <Icon />
                  {i.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
