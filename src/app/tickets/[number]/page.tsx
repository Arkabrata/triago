import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { onLeaveToday } from "@/lib/team-service";
import { getCurrentContext } from "@/lib/session";
import { PRIORITIES, STATUSES, formatHours, queueTime, slaLabel, slaState, slaStyle, statusLabel, ticketTimes } from "@/lib/tickets";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/badges";
import { ActionForm } from "@/components/action-form";
import { IntegrationLogo } from "@/components/integration-logo";
import { getAnthropicKey } from "@/lib/integrations";
import { visibleTickets } from "@/lib/ticket-service";
import { addComment, attachMeeting, rerunTriage, startZoomMeeting, updateTicket, uploadAttachment } from "../actions";

export const dynamic = "force-dynamic";

const input = "w-full rounded-md border border-black/15 bg-transparent px-2 py-1.5 dark:border-white/20";
const button = "rounded-md border border-black/15 px-3 py-1.5 text-sm dark:border-white/20";

export default async function TicketPage({ params }: { params: Promise<{ number: string }> }) {
  const number = Number((await params).number);
  if (!Number.isInteger(number)) notFound();

  const ctx = await getCurrentContext();
  const { workspace, role } = ctx;
  const canManage = role === "ADMIN" || role === "TEAM_LEAD";
  const staff = role !== "REQUESTER";
  const [ticket, members, zoom, categories] = await Promise.all([
    db.ticket.findFirst({
      where: { ...visibleTickets(ctx), number },
      include: {
        reporter: true,
        assignees: true,
        approver: true,
        category: true,
        labels: true,
        comments: { include: { author: true }, orderBy: { createdAt: "asc" } },
        attachments: { select: { id: true, filename: true, contentType: true, size: true, createdAt: true, uploader: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
      },
    }),
    db.membership.findMany({ where: { workspaceId: workspace.id, active: true }, include: { user: true } }),
    db.integration.findUnique({ where: { workspaceId_type: { workspaceId: workspace.id, type: "ZOOM" } } }),
    db.category.findMany({ where: { workspaceId: workspace.id, active: true }, orderBy: { name: "asc" } }),
  ]);
  if (!ticket) notFound();
  const aiAvailable = workspace.aiTriageEnabled && Boolean(await getAnthropicKey(workspace.id));
  const away = await onLeaveToday(workspace.id);
  const times = ticketTimes(ticket);
  const sla = slaState(ticket);
  const toLocalInput = (d: Date | null) => (d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_260px]">
      <article className="min-w-0 space-y-6">
        <header className="space-y-2">
          <p className="font-mono text-sm opacity-60">#{ticket.number}</p>
          <h1 className="text-2xl font-semibold">{ticket.title}</h1>
          <div className="flex flex-wrap gap-2">
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
            <SlaBadge ticket={ticket} />
            {ticket.category && <span className="text-xs opacity-70">{ticket.category.name}</span>}
            {ticket.labels.map((l) => (
              <span key={l.id} className="text-xs" style={{ color: l.color }}>
                {l.name}
              </span>
            ))}
          </div>
        </header>

        {ticket.isBlocked && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm">
            <strong>⛔ Blocked</strong>
            {ticket.blockedReason && <>: {ticket.blockedReason}</>}
            {ticket.blockedUntil && <span className="opacity-70"> · expected {ticket.blockedUntil.toLocaleDateString()}</span>}
          </div>
        )}

        <p className="whitespace-pre-wrap">
          {ticket.description || <em className="opacity-60">No description.</em>}
        </p>

        <section className="space-y-2">
          <h2 className="font-semibold">Attachments</h2>
          {ticket.attachments.length > 0 && (
            <ul className="space-y-1 text-sm">
              {ticket.attachments.map((a) => (
                <li key={a.id}>
                  <a href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer" className="underline">
                    {a.contentType === "application/pdf" ? "📄" : "🖼️"} {a.filename}
                  </a>{" "}
                  <span className="opacity-60">
                    {(a.size / 1024).toFixed(0)} KB · {a.uploader.name}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={uploadAttachment.bind(null, ticket.number)} className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              name="file"
              required
              accept="image/png,image/jpeg,image/gif,image/webp,application/pdf"
              className="text-sm"
              aria-label="Attachment file"
            />
            <button className={button}>Upload</button>
            <span className="text-xs opacity-60">Images or PDF, up to 2 MB</span>
          </ActionForm>
        </section>

        {(ticket.aiTriagedAt || aiAvailable) && (
          <section className="space-y-2 rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">AI triage</h2>
              {aiAvailable && staff && (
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
        {staff && (
          <>
        <ActionForm action={updateTicket.bind(null, ticket.number)} className="space-y-3">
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
            <span className="font-medium">Category</span>
            <select name="category" defaultValue={ticket.categoryId ?? ""} className={input}>
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.slaHours}h)</option>
              ))}
            </select>
          </label>
          <fieldset className="space-y-1">
            <legend className="font-medium">Assignees</legend>
            <input type="hidden" name="assigneesPresent" value="1" />
            <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border border-black/15 p-2 dark:border-white/20">
              {members.map((m) => (
                <label key={m.userId} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="assignees"
                    value={m.user.email}
                    defaultChecked={ticket.assignees.some((a) => a.id === m.userId)}
                  />
                  {m.user.name}
                  {away.has(m.userId) && <span className="text-xs text-sky-700 dark:text-sky-300">(on leave)</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block space-y-1">
            <span className="font-medium">Approver</span>
            <select name="approver" defaultValue={ticket.approver?.email ?? ""} className={input}>
              <option value="">None</option>
              {members.map((m) => (
                <option key={m.userId} value={m.user.email}>{m.user.name}</option>
              ))}
            </select>
          </label>
          <button className={`w-full ${button}`}>Save</button>
        </ActionForm>

        <ActionForm action={updateTicket.bind(null, ticket.number)} className="space-y-2">
          <input type="hidden" name="blockedPresent" value="1" />
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" name="isBlocked" defaultChecked={ticket.isBlocked} /> Blocked
          </label>
          <input name="blockedReason" defaultValue={ticket.blockedReason ?? ""} placeholder="Reason" maxLength={500} className={input} />
          <label className="block space-y-1">
            <span className="text-xs opacity-70">Expected unblock date</span>
            <input type="date" name="blockedUntil" defaultValue={ticket.blockedUntil?.toISOString().slice(0, 10) ?? ""} className={input} />
          </label>
          <button className={`w-full ${button}`}>Update blocked state</button>
        </ActionForm>

          </>
        )}
        {!staff && (
          <ActionForm action={updateTicket.bind(null, ticket.number)} className="space-y-2">
            <label className="block space-y-1">
              <span className="font-medium">Approver</span>
              <select name="approver" defaultValue={ticket.approver?.email ?? ""} className={input}>
                <option value="">None</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.user.email}>{m.user.name}</option>
                ))}
              </select>
            </label>
            <button className={`w-full ${button}`}>Save approver</button>
            <p className="text-xs opacity-60">
              Assigned to {ticket.assignees.map((a) => a.name).join(", ") || "nobody yet"}.
            </p>
          </ActionForm>
        )}
        <section className="space-y-2">
          <h2 className="font-medium">Time tracking</h2>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            <dt className="opacity-60">SLA</dt>
            <dd className={slaStyle[sla]}>{slaLabel[sla]}</dd>
            {ticket.slaDueAt && (
              <>
                <dt className="opacity-60">Due</dt>
                <dd>{ticket.slaDueAt.toLocaleString()}</dd>
              </>
            )}
            <dt className="opacity-60">Waiting in queue</dt>
            <dd>{formatHours(queueTime(ticket))}{!ticket.workStartedAt && " so far"}</dd>
            <dt className="opacity-60">Work time</dt>
            <dd>{formatHours(times.work)}</dd>
            <dt className="opacity-60">Total</dt>
            <dd>{formatHours(times.total)}</dd>
            {ticket.committedStartAt && (
              <>
                <dt className="opacity-60">Start delay</dt>
                <dd>{formatHours(times.startDelay)}</dd>
              </>
            )}
          </dl>
          <p className="text-xs opacity-60">
            Work starts the first time the ticket moves to In progress. Times are 24×7 wall-clock.
          </p>
          {canManage && (
            <ActionForm action={updateTicket.bind(null, ticket.number)} className="space-y-1">
              <label className="block space-y-1">
                <span className="text-xs opacity-70">Committed start</span>
                <input type="datetime-local" name="committedStartAt" defaultValue={toLocalInput(ticket.committedStartAt)} className={input} />
              </label>
              <button className={`w-full ${button}`}>Set committed start</button>
            </ActionForm>
          )}
        </section>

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
