import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { STATUSES, statusLabel } from "@/lib/tickets";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import { addComment, updateStatus } from "../actions";

export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: { params: Promise<{ number: string }> }) {
  const number = Number((await params).number);
  if (!Number.isInteger(number)) notFound();

  const { workspace } = await getCurrentContext();
  const ticket = await db.ticket.findUnique({
    where: { workspaceId_number: { workspaceId: workspace.id, number } },
    include: {
      reporter: true,
      assignee: true,
      labels: true,
      comments: { include: { author: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!ticket) notFound();

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_240px]">
      <article className="space-y-6">
        <header className="space-y-2">
          <p className="font-mono text-sm opacity-60">#{ticket.number}</p>
          <h1 className="text-2xl font-semibold">{ticket.title}</h1>
          <div className="flex gap-2">
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
          </div>
        </header>

        <p className="whitespace-pre-wrap">{ticket.description || <em className="opacity-60">No description.</em>}</p>

        <section className="space-y-4">
          <h2 className="font-semibold">Comments</h2>
          {ticket.comments.map((c) => (
            <div key={c.id} className="rounded-lg border border-black/10 p-3 dark:border-white/10">
              <p className="mb-1 text-sm opacity-70">
                {c.author.name} · {c.createdAt.toLocaleString()}
              </p>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </div>
          ))}
          <form action={addComment.bind(null, ticket.id)} className="space-y-2">
            <textarea
              name="body"
              required
              rows={3}
              placeholder="Write a comment…"
              className="w-full rounded-md border border-black/15 bg-transparent px-3 py-2 dark:border-white/20"
            />
            <button className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background">Comment</button>
          </form>
        </section>
      </article>

      <aside className="space-y-4 text-sm">
        <form action={updateStatus.bind(null, ticket.id)} className="space-y-2">
          <label className="block font-medium" htmlFor="status">Status</label>
          <select
            id="status"
            name="status"
            defaultValue={ticket.status}
            className="w-full rounded-md border border-black/15 bg-transparent px-2 py-1.5 dark:border-white/20"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>{statusLabel[s]}</option>
            ))}
          </select>
          <button className="w-full rounded-md border border-black/15 px-3 py-1.5 dark:border-white/20">Update</button>
        </form>
        <dl className="space-y-2">
          <div><dt className="opacity-60">Reporter</dt><dd>{ticket.reporter.name}</dd></div>
          <div><dt className="opacity-60">Assignee</dt><dd>{ticket.assignee?.name ?? "Unassigned"}</dd></div>
          <div>
            <dt className="opacity-60">Labels</dt>
            <dd>{ticket.labels.map((l) => l.name).join(", ") || "None"}</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}
