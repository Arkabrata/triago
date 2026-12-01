import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Triago",
  description: "Open-source, self-hostable ticketing with AI-assisted triage.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <header className="border-b border-black/10 dark:border-white/10">
          <nav className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
            <Link href="/tickets" className="font-semibold tracking-tight">
              Triago
            </Link>
            <Link href="/tickets" className="text-sm opacity-80 hover:opacity-100">
              Tickets
            </Link>
            <Link
              href="/tickets/new"
              className="ml-auto rounded-md bg-foreground px-3 py-1.5 text-sm text-background"
            >
              New ticket
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
