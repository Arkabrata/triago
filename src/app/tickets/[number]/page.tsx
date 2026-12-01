import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { PRIORITIES, STATUSES, statusLabel } from "@/lib/tickets";
import { PriorityBadge, StatusBadge } from "@/components/badges";
import { ActionForm } from "@/components/action-form";
import { IntegrationLogo } from "@/components/integration-logo";
import { getAnthropicKey } from "@/lib/integrations";
import { addComment, attachMeeting, rerunTriage, startZoomMeeting, updateTicket } from "../actions";

export const dynamic = "force-dynamic";

const input = "w-full rounded-md border border-black/15 bg-transparent px-2 py-1.5 dark:border-white/20";
const button = "rounded-md border border-black/15 px-3 py-1.5 text-sm dark:border-white/20";

export default async function TicketPage({ params }: { params: Promise<{ number: string }> }) {
  const number = Number((await params).number);
  if (!Number.isInteger(number)) notFound();

  const { workspace } = await getCurrentContext();
  const [ticket, members, zoom] = await Promise.all([
    db.ticket.findUnique({
      where: { workspaceId_number: { workspaceId: workspace.id, number } },
      include: {
        reporter: true,
        assignee: true,
        labels: true,
        comments: { include: { author: true }, orderBy: { createdAt: "asc" } },
      },
    }),
    db.membership.findMany({ where: { workspaceId: workspace.id }, include: { user: true } }),
    db.integration.findUnique({ where: { workspaceId_type: { workspaceId: workspace.id, type: "ZOOM" } } }),
  ]);
  if (!ticket) notFound();
  const aiAvailable = workspace.aiTriageEnabled && Boolean(await getAnthropicKey(workspace.id));

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_260px]">
      <article className="min-w-0 space-y-6">
        <header className="space-y-2">
          <p className="font-mono text-sm opacity-60">#{ticket.number}</p>
          <h1 className="text-2xl font-semibold">{ticket.title}</h1>
          <div className="flex flex-wrap gap-2">
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
            {ticket.labels.map((l) => (
              <span key={l.id} className="text-xs" style={{ color: l.color }}>
                {l.name}
              </span>
            ))}
          </div>
        </header>

        <p className="whitespace-pre-wrap">
          {ticket.description || <em className="opacity-60">No description.</em>}
        </p>

        {(ticket.aiTriagedAt || aiAvailable) && (
          <section className="space-y-2 rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">AI triage</h2>
              {aiAvailable && (
                <form action={rerunTriage.bind(null, ticket.number)}>
                  <button className="text-sm underline opacity-80">
                    {ticket.aiTriagedAt ? "Run again" : "Run now"}
                  </button>
                </form>
              )}
            </div>
            {ticket.aiTriagedAt ? (
              <>
                <p>{ticket.aiSummary}</p>
                {ticket.aiDuplicateOf && (
                  <p className="text-sm">
                    Possible duplicate of{" "}
                    <a className="underline" href={`/tickets/${ticket.aiDuplicateOf}`}>
                      #{ticket.aiDuplicateOf}
                    </a>
                  </p>
                )}
                {ticket.aiSuggestedReply && (
                  <details className="text-sm">
                    <summary className="cursor-pointer opacity-80">Suggested reply</summary>
                    <p className="mt-2 whitespace-pre-wrap">{ticket.aiSuggestedReply}</p>
                  </details>
                )}
              </>
            ) : (
              <p className="text-sm opacity-70">Triage is running or hasn&apos;t run yet. Refresh in a few seconds.</p>
            )}
          </section>
        )}

        {!ticket.aiTriagedAt && !aiAvailable && (
          <p className="text-sm opacity-70">
            Want Claude to triage tickets? <a href="/settings" className="underline">Add your Anthropic API key in Settings</a>.
          </p>
        )}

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
          <form action={addComment.bind(null, ticket.number)} className="space-y-2">
            <textarea name="body" required rows={3} placeholder="Write a comment…" className={input} />
            <button className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background">Comment</button>
          </form>
        </section>
      </article>

      <aside className="space-y-6 text-sm">
        <form action={updateTicket.bind(null, ticket.number)} className="space-y-3">
          <label className="block space-y-1">
            <span className="font-medium">Status</span>
            <select name="status" defaultValue={ticket.status} className={input}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{statusLabel[s]}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-medium">Priority</span>
            <select name="priority" defaultValue={ticket.priority} className={input}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p.toLowerCase()}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-medium">Assignee</span>
            <select name="assignee" defaultValue={ticket.assignee?.email ?? ""} className={input}>
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.user.email}>{m.user.name}</option>
              ))}
            </select>
          </label>
          <button className={`w-full ${button}`}>Save</button>
        </form>

        <section className="space-y-3">
          <h2 className="font-medium">Meeting</h2>
          {ticket.meetingUrl && (
            <a href={ticket.meetingUrl} target="_blank" rel="noreferrer" className="block truncate text-indigo-600 underline dark:text-indigo-400">
              Join meeting
            </a>
          )}
          <div className="flex flex-wrap gap-2">
            {zoom?.enabled && (
              <ActionForm action={startZoomMeeting.bind(null, ticket.number)}>
                <button className={`inline-flex items-center gap-2 ${button}`}>
                  <IntegrationLogo id="zoom" size={18} /> Start Zoom
                </button>
              </ActionForm>
            )}
            <a href="https://meet.google.com/new" target="_blank" rel="noreferrer" className={`inline-flex items-center gap-2 ${button}`}>
              <IntegrationLogo id="meet" size={18} /> New Meet
            </a>
          </div>
          <ActionForm action={attachMeeting.bind(null, ticket.number)} className="space-y-2">
            <input type="hidden" name="provider" value="Meeting" />
            <input name="url" type="url" required placeholder="Paste a Meet, Zoom or Teams link" className={input} />
            <button className={`w-full ${button}`}>Attach link</button>
          </ActionForm>
        </section>

        <dl className="space-y-2">
          <div><dt className="opacity-60">Reporter</dt><dd>{ticket.reporter.name}</dd></div>
          <div><dt className="opacity-60">Created</dt><dd>{ticket.createdAt.toLocaleString()}</dd></div>
        </dl>
      </aside>
    </div>
  );
}
