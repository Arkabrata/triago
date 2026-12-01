import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { PRIORITIES, STATUSES, statusLabel, type Priority, type Status } from "@/lib/tickets";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/badges";
import { visibleTickets } from "@/lib/ticket-service";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";

type Search = {
  status?: string;
  priority?: string;
  category?: string;
  assignee?: string;
  q?: string;
  view?: string;
};

const VIEWS = [
  { id: "", label: "All" },
  { id: "open", label: "Open work" },
  { id: "mine", label: "Assigned to me" },
  { id: "unassigned", label: "Unassigned" },
  { id: "overdue", label: "Overdue" },
  { id: "blocked", label: "Blocked" },
] as const;

const select = "rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";

export default async function TicketsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const ctx = await getCurrentContext();
  const { workspace, user, role } = ctx;
  const status = STATUSES.includes(sp.status as Status) ? (sp.status as Status) : undefined;
  const priority = PRIORITIES.includes(sp.priority as Priority) ? (sp.priority as Priority) : undefined;
  const q = sp.q?.trim().slice(0, 100);
  const notDone: Prisma.TicketWhereInput = { status: { notIn: ["RESOLVED", "CLOSED"] } };

  const filters: Prisma.TicketWhereInput = {
    status,
    priority,
    ...(sp.category ? { categoryId: sp.category } : {}),
    ...(sp.assignee ? { assignees: { some: { id: sp.assignee } } } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            ...(Number.isInteger(Number(q.replace("#", ""))) ? [{ number: Number(q.replace("#", "")) }] : []),
          ],
        }
      : {}),
    ...(sp.view === "open" ? notDone : {}),
    ...(sp.view === "mine" ? { ...notDone, assignees: { some: { id: user.id } } } : {}),
    ...(sp.view === "unassigned" ? { ...notDone, assignees: { none: {} } } : {}),
    ...(sp.view === "overdue" ? { ...notDone, slaDueAt: { lt: new Date() } } : {}),
    ...(sp.view === "blocked" ? { ...notDone, isBlocked: true } : {}),
  };
  // Visibility (employees see only their own requests) and filters are ANDed
  // so a filter's OR can never widen what someone may see.
  const where: Prisma.TicketWhereInput = { AND: [visibleTickets(ctx), filters] };

  const [tickets, categories, members] = await Promise.all([
    db.ticket.findMany({
      where,
      include: { assignees: true, labels: true, category: true },
      orderBy: [{ updatedAt: "desc" }],
      take: 200,
    }),
    db.category.findMany({ where: { workspaceId: workspace.id }, orderBy: { name: "asc" } }),
    db.membership.findMany({ where: { workspaceId: workspace.id, active: true }, include: { user: true } }),
  ]);

  const viewHref = (view: string) => {
    const p = new URLSearchParams(Object.entries({ ...sp, view }).filter(([, v]) => v) as [string, string][]);
    return `/tickets${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">{role === "REQUESTER" ? "My requests" : "Tickets"}</h1>

      <nav className="flex flex-wrap gap-2 text-sm">
        {VIEWS.map((v) => (
          <Link
            key={v.id}
            href={viewHref(v.id)}
            className={`rounded-full border px-3 py-1 ${
              (sp.view ?? "") === v.id ? "border-foreground bg-foreground text-background" : "border-black/15 dark:border-white/20"
            }`}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      <form className="flex flex-wrap items-center gap-2" action="/tickets">
        {sp.view && <input type="hidden" name="view" value={sp.view} />}
        <input name="q" defaultValue={q} placeholder="Search title, description or #number" className={`${select} min-w-56 flex-1`} />
        <select name="status" defaultValue={status ?? ""} className={select} aria-label="Status">
          <option value="">Any status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
        </select>
        <select name="priority" defaultValue={priority ?? ""} className={select} aria-label="Priority">
          <option value="">Any priority</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{p.toLowerCase()}</option>)}
        </select>
        <select name="category" defaultValue={sp.category ?? ""} className={select} aria-label="Category">
          <option value="">Any category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select name="assignee" defaultValue={sp.assignee ?? ""} className={select} aria-label="Assignee">
          <option value="">Anyone</option>
          {members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}
        </select>
        <button className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background">Filter</button>
        {(q || status || priority || sp.category || sp.assignee) && (
          <Link href={viewHref(sp.view ?? "")} className="text-sm underline opacity-70">Clear</Link>
        )}
      </form>

      {tickets.length === 0 ? (
        <p className="opacity-70">No tickets match.</p>
      ) : (
        <ul className="divide-y divide-black/10 rounded-lg border border-black/10 dark:divide-white/10 dark:border-white/10">
          {tickets.map((t) => (
            <li key={t.id}>
              <Link href={`/tickets/${t.number}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-black/5 dark:hover:bg-white/5">
                <span className="font-mono text-sm opacity-60">#{t.number}</span>
                <span className="min-w-0 flex-1 truncate">
                  {t.isBlocked && <span title={t.blockedReason ?? "Blocked"}>⛔ </span>}
                  {t.title}
                </span>
                {t.category && <span className="text-xs opacity-60">{t.category.name}</span>}
                {t.labels.map((l) => (
                  <span key={l.id} className="text-xs" style={{ color: l.color }}>{l.name}</span>
                ))}
                <SlaBadge ticket={t} />
                <PriorityBadge priority={t.priority} />
                <StatusBadge status={t.status} />
                <span className="w-32 truncate text-right text-sm opacity-70">
                  {t.assignees.length ? t.assignees.map((a) => a.name.split(" ")[0]).join(", ") : "Unassigned"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
