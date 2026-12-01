import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { onLeaveToday } from "@/lib/team-service";
import { getCurrentContext } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { PRIORITIES } from "@/lib/tickets";
import { STORY_POINTS, TASK_STATUSES, WORK_TYPES, sprintPhase, taskStatusLabel } from "@/lib/projects";
import {
  addDependency,
  addSubtask,
  addTaskComment,
  deleteSubtask,
  removeDependency,
  toggleSubtask,
  updateTask,
} from "../../../actions";

export const dynamic = "force-dynamic";

const input = "w-full rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";
const button = "rounded-md border border-black/15 px-3 py-1.5 text-sm dark:border-white/20";

export default async function TaskPage({ params }: { params: Promise<{ key: string; number: string }> }) {
  const { key: rawKey, number: rawNumber } = await params;
  const number = Number(rawNumber);
  if (!Number.isInteger(number)) notFound();
  const { workspace, role } = await getCurrentContext();
  const canEdit = role !== "REQUESTER";

  const project = await db.project.findUnique({
    where: { workspaceId_key: { workspaceId: workspace.id, key: rawKey.toUpperCase() } },
    include: { sprints: { orderBy: { startDate: "asc" } } },
  });
  if (!project) notFound();
  const [task, members] = await Promise.all([
    db.task.findUnique({
      where: { projectId_number: { projectId: project.id, number } },
      include: {
        assignees: true,
        reporter: true,
        sprint: true,
        subtasks: { orderBy: { position: "asc" } },
        blockedBy: { orderBy: { number: "asc" } },
        blocking: { orderBy: { number: "asc" } },
        comments: { include: { author: true }, orderBy: { createdAt: "asc" } },
        events: { include: { actor: true }, orderBy: { createdAt: "desc" }, take: 15 },
      },
    }),
    db.membership.findMany({ where: { workspaceId: workspace.id, active: true, role: { not: "REQUESTER" } }, include: { user: true } }),
  ]);
  if (!task) notFound();

  const away = await onLeaveToday(workspace.id);
  const k = project.key;
  const ref = (n: number) => `${k}-${n}`;
  const subDone = task.subtasks.filter((s) => s.done).length;
  const waiting = task.blockedBy.filter((b) => b.status !== "DONE");

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_280px]">
      <article className="min-w-0 space-y-6">
        <header className="space-y-1">
          <p className="text-sm opacity-60">
            <Link href="/projects" className="underline">Projects</Link> /{" "}
            <Link href={`/projects/${k}`} className="underline">{k}</Link> / {ref(task.number)}
          </p>
          <h1 className="text-2xl font-semibold">{task.title}</h1>
          <p className="text-sm opacity-70">
            {taskStatusLabel[task.status]}
            {task.sprint && <> · {task.sprint.name}</>}
            {task.storyPoints !== null && <> · {task.storyPoints} points</>} · reported by {task.reporter.name}
          </p>
        </header>

        {waiting.length > 0 && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm">
            ⛔ Waiting on {waiting.map((b) => ref(b.number)).join(", ")}
          </div>
        )}

        <p className="whitespace-pre-wrap">{task.description || <em className="opacity-60">No description.</em>}</p>

        <section className="space-y-2">
          <h2 className="font-semibold">
            Subtasks {task.subtasks.length > 0 && <span className="text-sm font-normal opacity-60">{subDone}/{task.subtasks.length}</span>}
          </h2>
          {task.subtasks.length > 0 && (
            <div className="h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
              <div className="h-full bg-green-500" style={{ width: `${(subDone / task.subtasks.length) * 100}%` }} />
            </div>
          )}
          <ul className="space-y-1">
            {task.subtasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <form action={toggleSubtask.bind(null, k, task.number, s.id)}>
                  <button disabled={!canEdit} aria-label={s.done ? `Mark "${s.title}" not done` : `Mark "${s.title}" done`} className="w-5">
                    {s.done ? "☑" : "☐"}
                  </button>
                </form>
                <span className={s.done ? "line-through opacity-60" : ""}>{s.title}</span>
                {canEdit && (
                  <form action={deleteSubtask.bind(null, k, task.number, s.id)} className="ml-auto">
                    <button className="text-xs opacity-50 hover:opacity-100" aria-label={`Delete subtask "${s.title}"`}>✕</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {canEdit && (
            <ActionForm action={addSubtask.bind(null, k, task.number)} className="flex gap-2">
              <input name="title" required placeholder="Add a subtask" className={input} aria-label="New subtask" />
              <button className={button}>Add</button>
            </ActionForm>
          )}
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">Dependencies</h2>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="mb-1 opacity-70">Waiting on</p>
              {task.blockedBy.length === 0 && <p className="opacity-50">Nothing</p>}
              <ul className="space-y-1">
                {task.blockedBy.map((b) => (
                  <li key={b.id} className="flex items-center gap-2">
                    <Link href={`/projects/${k}/tasks/${b.number}`} className={`underline ${b.status === "DONE" ? "line-through opacity-60" : ""}`}>
                      {ref(b.number)} {b.title}
                    </Link>
                    {canEdit && (
                      <form action={removeDependency.bind(null, k, task.number, b.id)}>
                        <button className="text-xs opacity-50 hover:opacity-100" aria-label={`Remove dependency on ${ref(b.number)}`}>✕</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 opacity-70">Blocking</p>
              {task.blocking.length === 0 && <p className="opacity-50">Nothing</p>}
              <ul className="space-y-1">
                {task.blocking.map((b) => (
                  <li key={b.id}>
                    <Link href={`/projects/${k}/tasks/${b.number}`} className="underline">{ref(b.number)} {b.title}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {canEdit && (
            <ActionForm action={addDependency.bind(null, k, task.number)} className="flex gap-2">
              <input name="blocker" required placeholder={`Waits on… e.g. ${k}-3`} className={input} aria-label="Task this one waits on" />
              <button className={button}>Add</button>
            </ActionForm>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-semibold">Comments</h2>
          {task.comments.map((c) => (
            <div key={c.id} className="rounded-lg border border-black/10 p-3 dark:border-white/10">
              <p className="mb-1 text-sm opacity-70">{c.author.name} · {c.createdAt.toLocaleString()}</p>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </div>
          ))}
          <ActionForm action={addTaskComment.bind(null, k, task.number)} className="space-y-2">
            <textarea name="body" required rows={3} placeholder="Write a comment…" className={input} aria-label="Comment" />
            <button className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background">Comment</button>
          </ActionForm>
        </section>

        <section className="space-y-1 text-sm">
          <h2 className="font-semibold">History</h2>
          <ul className="space-y-0.5 opacity-80">
            {task.events.map((e) => {
              const d = (e.data ?? {}) as Record<string, string | number | null>;
              const what =
                e.type === "created" ? "created the task"
                : e.type === "status" ? `moved it ${taskStatusLabel[d.from as "TODO"] ?? d.from} → ${taskStatusLabel[d.to as "TODO"] ?? d.to}`
                : e.type === "points" ? `changed points ${d.from ?? "—"} → ${d.to ?? "—"}`
                : e.type === "sprint" ? (d.to ? "added it to a sprint" : "moved it to the backlog")
                : e.type;
              return (
                <li key={e.id}>
                  <span className="opacity-60">{e.createdAt.toLocaleString()}</span> · {e.actor?.name ?? "Triago"} {what}
                </li>
              );
            })}
          </ul>
        </section>
      </article>

      <aside className="text-sm">
        <ActionForm action={updateTask.bind(null, k, task.number)} className="space-y-3">
          <fieldset disabled={!canEdit} className="space-y-3">
            <label className="block space-y-1">
              <span className="font-medium">Title</span>
              <input name="title" defaultValue={task.title} required className={input} />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Description</span>
              <textarea name="description" defaultValue={task.description} rows={4} className={input} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="font-medium">Status</span>
                <select name="status" defaultValue={task.status} className={input}>
                  {TASK_STATUSES.map((s) => <option key={s} value={s}>{taskStatusLabel[s]}</option>)}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Priority</span>
                <select name="priority" defaultValue={task.priority} className={input}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p.toLowerCase()}</option>)}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Points</span>
                <select name="storyPoints" defaultValue={task.storyPoints?.toString() ?? ""} className={input}>
                  <option value="">—</option>
                  {STORY_POINTS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Work type</span>
                <select name="workType" defaultValue={task.workType} className={input}>
                  {WORK_TYPES.map((w) => <option key={w} value={w}>{w === "PROJECT" ? "Project" : "Internal"}</option>)}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-medium">Sprint</span>
              <select name="sprintId" defaultValue={task.sprintId ?? ""} className={input}>
                <option value="">Backlog</option>
                {project.sprints.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}{sprintPhase(s) === "active" ? " (active)" : ""}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Due date</span>
              <input type="date" name="dueDate" defaultValue={task.dueDate?.toISOString().slice(0, 10) ?? ""} className={input} />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Labels</span>
              <input name="labels" defaultValue={task.labels.join(", ")} placeholder="frontend, api" className={input} />
            </label>
            <fieldset className="space-y-1">
              <legend className="font-medium">Assignees</legend>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border border-black/15 p-2 dark:border-white/20">
                {members.map((m) => (
                  <label key={m.userId} className="flex items-center gap-2">
                    <input type="checkbox" name="assignees" value={m.user.email} defaultChecked={task.assignees.some((a) => a.id === m.userId)} />
                    {m.user.name}
                    {away.has(m.userId) && <span className="text-xs text-sky-700 dark:text-sky-300">(on leave)</span>}
                  </label>
                ))}
              </div>
            </fieldset>
            {canEdit && <button className={`w-full ${button}`}>Save</button>}
          </fieldset>
        </ActionForm>
      </aside>
    </div>
  );
}
