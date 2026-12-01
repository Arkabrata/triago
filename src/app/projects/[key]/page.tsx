import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { PROJECT_STATUSES, TASK_STATUSES, projectStatusLabel, sprintPhase, type TaskStatusT } from "@/lib/projects";
import { createSprint, quickAddTask, setProjectStatus } from "../actions";
import { Board, type BoardTask } from "./board";

export const dynamic = "force-dynamic";

const input = "rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";

export default async function ProjectBoard({
  params,
  searchParams,
}: {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ sprint?: string }>;
}) {
  const { key: rawKey } = await params;
  const { sprint: sprintParam } = await searchParams;
  const { workspace, role } = await getCurrentContext();
  const canEdit = role !== "REQUESTER";

  const project = await db.project.findUnique({
    where: { workspaceId_key: { workspaceId: workspace.id, key: rawKey.toUpperCase() } },
    include: { owner: true, sprints: { orderBy: { startDate: "asc" } } },
  });
  if (!project) notFound();

  const now = new Date();
  const active = project.sprints.find((s) => sprintPhase(s, now) === "active");
  // Default view: the active sprint if there is one, otherwise everything.
  const view = sprintParam ?? (active ? active.id : "all");
  const selectedSprint = project.sprints.find((s) => s.id === view) ?? null;

  const tasks = await db.task.findMany({
    where: {
      projectId: project.id,
      ...(view === "backlog" ? { sprintId: null } : selectedSprint ? { sprintId: selectedSprint.id } : {}),
    },
    include: {
      assignees: { select: { name: true } },
      subtasks: { select: { done: true } },
      blockedBy: { select: { status: true } },
    },
    orderBy: [{ position: "asc" }],
  });

  const boardTasks: BoardTask[] = tasks.map((t) => ({
    id: t.id,
    number: t.number,
    title: t.title,
    status: t.status,
    priority: t.priority,
    storyPoints: t.storyPoints,
    labels: t.labels,
    assignees: t.assignees.map((a) => a.name.split(" ")[0]),
    subtasksDone: t.subtasks.filter((s) => s.done).length,
    subtasksTotal: t.subtasks.length,
    waitingOn: t.blockedBy.filter((b) => b.status !== "DONE").length,
    dueDate: t.dueDate?.toISOString().slice(0, 10) ?? null,
    overdue: Boolean(t.dueDate && t.dueDate < now && t.status !== "DONE"),
  }));

  const sprintIdForNew = view === "backlog" || view === "all" ? null : (selectedSprint?.id ?? null);
  const quickAdd = Object.fromEntries(
    TASK_STATUSES.map((status: TaskStatusT) => [
      status,
      <ActionForm key={status} action={quickAddTask.bind(null, project.key, status, sprintIdForNew)}>
        <input name="title" required placeholder="+ Add task" className={`w-full ${input} border-dashed`} aria-label={`Add task to ${status}`} />
      </ActionForm>,
    ]),
  ) as Record<TaskStatusT, React.ReactNode>;

  const total = boardTasks.reduce((n, t) => n + (t.storyPoints ?? 0), 0);
  const done = boardTasks.filter((t) => t.status === "DONE").reduce((n, t) => n + (t.storyPoints ?? 0), 0);
  const tab = (id: string, label: string) => (
    <Link
      key={id}
      href={`/projects/${project.key}?sprint=${id}`}
      className={`rounded-full border px-3 py-1 ${view === id ? "border-foreground bg-foreground text-background" : "border-black/15 dark:border-white/20"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm opacity-60">
            <Link href="/projects" className="underline">Projects</Link> / {project.key}
          </p>
          <h1 className="text-2xl font-semibold">{project.name}</h1>
          {project.description && <p className="max-w-2xl text-sm opacity-70">{project.description}</p>}
          <p className="text-xs opacity-60">Owner {project.owner.name}</p>
        </div>
        {canEdit && (
          <form action={setProjectStatus.bind(null, project.key)} className="flex items-center gap-2">
            <select name="status" defaultValue={project.status} className={input} aria-label="Project status">
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{projectStatusLabel[s]}</option>)}
            </select>
            <button className={input}>Update</button>
          </form>
        )}
      </header>

      <nav className="flex flex-wrap items-center gap-2 text-sm">
        {tab("all", "All tasks")}
        {tab("backlog", "Backlog")}
        {project.sprints.map((s) => {
          const phase = sprintPhase(s, now);
          return tab(s.id, `${s.name}${phase === "active" ? " · active" : phase === "finished" ? " · done" : ""}`);
        })}
      </nav>

      {selectedSprint && (
        <p className="text-sm opacity-80">
          {selectedSprint.startDate.toLocaleDateString()} – {selectedSprint.endDate.toLocaleDateString()}
          {selectedSprint.goal && <> · Goal: {selectedSprint.goal}</>} · {done}/{total} points done
        </p>
      )}

      <Board projectKey={project.key} tasks={boardTasks} canEdit={canEdit} quickAdd={quickAdd} />

      {canEdit && (
        <details className="max-w-xl rounded-lg border border-black/10 p-4 dark:border-white/10">
          <summary className="cursor-pointer font-medium">New sprint</summary>
          <ActionForm action={createSprint.bind(null, project.key)} className="mt-3 space-y-2">
            <input name="name" required placeholder={`Sprint ${project.sprints.length + 1}`} className={`w-full ${input}`} aria-label="Sprint name" />
            <input name="goal" placeholder="Sprint goal (optional)" className={`w-full ${input}`} aria-label="Sprint goal" />
            <div className="flex gap-2">
              <label className="flex-1 text-xs opacity-80">
                Start <input type="date" name="startDate" required className={`w-full ${input}`} />
              </label>
              <label className="flex-1 text-xs opacity-80">
                End <input type="date" name="endDate" required className={`w-full ${input}`} />
              </label>
            </div>
            <button className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background">Create sprint</button>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
