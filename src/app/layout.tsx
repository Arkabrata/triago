import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ViewTransition } from "react";
import { AppNav } from "@/components/nav";
import { logout } from "./auth-actions";
import { DEMO_MODE } from "@/lib/demo";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";
import "./globals.css";

export const metadata: Metadata = {
  title: "Triago",
  description: "Open-source, self-hostable ticketing with AI-assisted triage.",
};

export const viewport: Viewport = {
  // Lets the bottom tab bar sit above the iPhone home indicator.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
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
          <div className="bg-accent px-4 py-1.5 text-center text-xs font-medium text-white">
            Public demo · data resets every night ·{" "}
            <a href="https://github.com/Arkabrata/triago" className="underline">
              Star or self-host Triago on GitHub
            </a>
          </div>
        )}
        {user && role ? (
          <AppNav
            role={role}
            unread={unread}
            userName={user.name}
            signOut={
              <form action={logout}>
                <button className="rounded-lg px-2 py-1.5 text-sm text-muted hover:text-foreground">Sign out</button>
              </form>
            }
          />
        ) : (
          <header className="sticky top-0 z-40 border-b border-separator/60 bg-background/75 backdrop-blur-xl">
            <nav className="mx-auto flex h-14 max-w-6xl items-center px-4">
              <Link href="/login" className="flex items-center gap-2 text-[17px] font-semibold tracking-tight">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.svg" alt="" width={26} height={26} className="rounded-[7px]" />
                Triago
              </Link>
            </nav>
          </header>
        )}
        {user?.mustChangePassword && (
          <div className="bg-amber-500/15 px-4 py-2 text-center text-sm backdrop-blur">
            You&apos;re signed in with a temporary password.{" "}
            <Link href="/account" className="link font-medium">Choose your own</Link>
          </div>
        )}
        <ViewTransition name="page">
          <main className={`mx-auto max-w-6xl px-4 pt-6 sm:pt-8 ${user ? "pb-28 md:pb-12" : "pb-12"}`}>{children}</main>
        </ViewTransition>
      </body>
    </html>
  );
}
