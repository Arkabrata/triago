import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { STATUSES, statusLabel, type Status } from "@/lib/tickets";
import { PriorityBadge, StatusBadge } from "@/components/badges";

export const dynamic = "force-dynamic";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const filter = STATUSES.includes(status as Status) ? (status as Status) : undefined;
  const { workspace } = await getCurrentContext();

  const tickets = await db.ticket.findMany({
    where: { workspaceId: workspace.id, status: filter },
    include: { assignee: true, labels: true },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Tickets</h1>

      <div className="flex flex-wrap gap-2 text-sm">
        <FilterLink href="/tickets" active={!filter}>All</FilterLink>
        {STATUSES.map((s) => (
          <FilterLink key={s} href={`/tickets?status=${s}`} active={filter === s}>
            {statusLabel[s]}
          </FilterLink>
        ))}
      </div>

      {tickets.length === 0 ? (
        <p className="opacity-70">No tickets here yet.</p>
      ) : (
        <ul className="divide-y divide-black/10 rounded-lg border border-black/10 dark:divide-white/10 dark:border-white/10">
          {tickets.map((t) => (
            <li key={t.id}>
              <Link
                href={`/tickets/${t.number}`}
                className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <span className="font-mono text-sm opacity-60">#{t.number}</span>
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                {t.labels.map((l) => (
                  <span key={l.id} className="text-xs" style={{ color: l.color }}>
                    {l.name}
                  </span>
                ))}
                <PriorityBadge priority={t.priority} />
                <StatusBadge status={t.status} />
                <span className="w-28 truncate text-right text-sm opacity-70">
                  {t.assignee?.name ?? "Unassigned"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 ${
        active ? "border-foreground bg-foreground text-background" : "border-black/15 dark:border-white/20"
      }`}
    >
      {children}
    </Link>
  );
}
