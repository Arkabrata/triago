import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { emailConfigured, pushConfigured } from "@/lib/notifications";
import { markAllRead, setEmailNotifications } from "./actions";
import { PushToggle } from "./push";

export const dynamic = "force-dynamic";

const card = "space-y-3 rounded-lg border border-black/10 p-4 dark:border-white/10";

export default async function NotificationsPage() {
  const { user, workspace, role } = await getCurrentContext();
  const [items, overdue] = await Promise.all([
    db.notification.findMany({
      where: { userId: user.id, workspaceId: workspace.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    role === "REQUESTER"
      ? Promise.resolve([])
      : db.ticket.findMany({
          where: {
            workspaceId: workspace.id,
            status: { notIn: ["RESOLVED", "CLOSED"] },
            slaDueAt: { lt: new Date() },
            assignees: { some: { id: user.id } },
          },
          select: { number: true, title: true, slaDueAt: true },
          orderBy: { slaDueAt: "asc" },
        }),
  ]);
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_280px]">
      <section className="min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">Notifications</h1>
          {unread > 0 && (
            <form action={markAllRead}>
              <button className="text-sm underline opacity-80">Mark all read</button>
            </form>
          )}
        </div>

        {overdue.length > 0 && (
          <div className="space-y-1 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm">
            <p className="font-medium">⏰ Past SLA and assigned to you</p>
            <ul>
              {overdue.map((t) => (
                <li key={t.number}>
                  <Link href={`/tickets/${t.number}`} className="underline">#{t.number} {t.title}</Link>{" "}
                  <span className="opacity-60">due {t.slaDueAt!.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {items.length === 0 ? (
          <p className="opacity-70">Nothing yet. You&apos;ll hear about tickets and tasks you&apos;re part of.</p>
        ) : (
          <ul className="divide-y divide-black/10 rounded-lg border border-black/10 dark:divide-white/10 dark:border-white/10">
            {items.map((n) => (
              <li key={n.id}>
                <a href={`/notifications/open/${n.id}`} className="flex gap-3 px-4 py-3 hover:bg-black/5 dark:hover:bg-white/5">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "" : "bg-indigo-500"}`} aria-label={n.readAt ? undefined : "Unread"} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate ${n.readAt ? "opacity-80" : "font-medium"}`}>{n.title}</span>
                    {n.body && <span className="block truncate text-sm opacity-70">{n.body}</span>}
                  </span>
                  <span className="shrink-0 text-xs opacity-60">{n.createdAt.toLocaleString()}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <aside className="space-y-4">
        <div className={card}>
          <h2 className="font-semibold">Email</h2>
          {emailConfigured() ? (
            <form action={setEmailNotifications} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="enabled" id="email" defaultChecked={user.emailNotifications} />
              <label htmlFor="email" className="flex-1">Email me these updates</label>
              <button className="rounded-md border border-black/15 px-2 py-1 dark:border-white/20">Save</button>
            </form>
          ) : (
            <p className="text-sm opacity-70">Email isn&apos;t set up on this server (EMAIL_API_KEY and EMAIL_FROM).</p>
          )}
        </div>
        <div className={card}>
          <h2 className="font-semibold">Browser push</h2>
          {pushConfigured() ? (
            <PushToggle publicKey={process.env.VAPID_PUBLIC_KEY!} />
          ) : (
            <p className="text-sm opacity-70">Push isn&apos;t set up on this server (VAPID keys).</p>
          )}
        </div>
      </aside>
    </div>
  );
}
