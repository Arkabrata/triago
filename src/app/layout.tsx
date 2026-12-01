import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "./auth-actions";
import { DEMO_MODE } from "@/lib/demo";
import { getSessionUser } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Triago",
  description: "Open-source, self-hostable ticketing with AI-assisted triage.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser();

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
                <Link href="/settings" className="text-sm opacity-80 hover:opacity-100">
                  Settings
                </Link>
                <div className="ml-auto flex items-center gap-4">
                  <span className="hidden text-sm opacity-70 sm:inline">{user.name}</span>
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
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
