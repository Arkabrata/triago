import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "./auth-actions";
import { DEMO_MODE } from "@/lib/demo";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import "./globals.css";

export const metadata: Metadata = {
  title: "Triago",
  description: "Open-source, self-hostable ticketing with AI-assisted triage.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser();
  const membership = user
    ? await db.membership.findFirst({ where: { userId: user.id, active: true }, select: { role: true } })
    : null;
  const role = membership?.role;
  const unread = user ? await db.notification.count({ where: { userId: user.id, readAt: null } }) : 0;

  return (
    <html lang="en">
      <body className="antialiased">
        {DEMO_MODE && (
          <div className="bg-indigo-600 px-4 py-1.5 text-center text-xs text-white">
            Public demo · data resets every night ·{" "}
            <a href="https://github.com/Arkabrata/triago" className="underline">
              Star or self-host Triago on GitHub
            </a>
          </div>
        )}
        <header className="border-b border-black/10 dark:border-white/10">
          <nav className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
            <Link href={user ? "/tickets" : "/login"} className="flex items-center gap-2 font-semibold tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" alt="" width={24} height={24} />
              Triago
            </Link>
            {user && (
              <>
                <Link href="/tickets" className="text-sm opacity-80 hover:opacity-100">
                  Tickets
                </Link>
                <Link href="/projects" className="text-sm opacity-80 hover:opacity-100">
                  Projects
                </Link>
                {role && role !== "REQUESTER" && (
                  <>
                    <Link href="/team" className="text-sm opacity-80 hover:opacity-100">
                      Team
                    </Link>
                    <Link href="/reports" className="text-sm opacity-80 hover:opacity-100">
                      Reports
                    </Link>
                  </>
                )}
                {role === "ADMIN" && (
                  <Link href="/admin" className="text-sm opacity-80 hover:opacity-100">
                    Admin
                  </Link>
                )}
                <Link href="/settings" className="text-sm opacity-80 hover:opacity-100">
                  Settings
                </Link>
                <div className="ml-auto flex items-center gap-4">
                  <Link
                    href="/notifications"
                    className="relative text-sm opacity-80 hover:opacity-100"
                    aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                    </svg>
                    {unread > 0 && (
                      <span className="absolute -right-2 -top-1.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                        {unread > 99 ? "99+" : unread}
                      </span>
                    )}
                  </Link>
                  <Link href="/account" className="hidden text-sm opacity-70 hover:opacity-100 sm:inline">
                    {user.name}
                  </Link>
                  <form action={logout}>
                    <button className="text-sm opacity-80 hover:opacity-100">Sign out</button>
                  </form>
                  <Link
                    href="/tickets/new"
                    className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background"
                  >
                    New ticket
                  </Link>
                </div>
              </>
            )}
          </nav>
        </header>
        {user?.mustChangePassword && (
          <div className="bg-amber-500/15 px-4 py-2 text-center text-sm">
            You&apos;re signed in with a temporary password.{" "}
            <Link href="/account" className="underline">Choose your own</Link>
          </div>
        )}
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
