import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { projectStatusLabel } from "@/lib/projects";
import { createProject } from "./actions";

export const dynamic = "force-dynamic";

const input = "field w-full";

export default async function ProjectsPage() {
  const { workspace, role } = await getCurrentContext();
  const projects = await db.project.findMany({
    where: { workspaceId: workspace.id, status: { not: "ARCHIVED" } },
    include: { owner: true, tasks: { select: { status: true, storyPoints: true } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <div className="space-y-8">
      <h1 className="text-[28px] font-bold tracking-tight sm:text-3xl">Projects</h1>

      {projects.length === 0 && <p className="opacity-70">No projects yet.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {projects.map((p) => {
          const done = p.tasks.filter((t) => t.status === "DONE").length;
          const pct = p.tasks.length ? Math.round((done / p.tasks.length) * 100) : 0;
          const points = p.tasks.reduce((n, t) => n + (t.storyPoints ?? 0), 0);
          return (
            <Link
              key={p.id}
              href={`/projects/${p.key}`}
              className="ios-card space-y-3 p-4 sm:p-5 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs opacity-60">{p.key}</p>
                  <h2 className="font-semibold">{p.name}</h2>
                </div>
                <span className="rounded border border-separator px-2 py-0.5 text-xs">
                  {projectStatusLabel[p.status]}
                </span>
              </div>
              {p.description && <p className="line-clamp-2 text-sm opacity-70">{p.description}</p>}
              <div className="h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10" aria-label={`${pct}% done`}>
                <div className="h-full bg-indigo-500" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-xs opacity-70">
                {done}/{p.tasks.length} tasks done · {points} points · owner {p.owner.name}
              </p>
            </Link>
          );
        })}
      </div>

      {role !== "REQUESTER" && (
        <section className="max-w-lg ios-card space-y-3 p-4 sm:p-5">
          <h2 className="font-semibold">New project</h2>
          <ActionForm action={createProject} className="space-y-3">
            <div className="flex gap-2">
              <input name="name" required placeholder="Website relaunch" className={input} aria-label="Project name" />
              <input name="key" required placeholder="WEB" maxLength={6} className="field w-28 shrink-0 uppercase" aria-label="Project key" />
            </div>
            <textarea name="description" rows={2} placeholder="What is this project about?" className={input} aria-label="Description" />
            <p className="text-xs opacity-60">The key prefixes task ids, e.g. WEB-12.</p>
            <button className="btn btn-primary">Create project</button>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
