import { db } from "./db";
import { sprintPhase } from "./projects";
import { sprintSeries, statsByCategory, ticketStats, velocity } from "./reports";

/** Loads everything the Reports page shows for one workspace. */
export async function loadReports(workspaceId: string, opts: { days: number; projectKey?: string; sprintId?: string }) {
  const now = new Date();
  const since = new Date(now.getTime() - opts.days * 86_400_000);

  const [periodTickets, openTickets, members, openTasks, projects, blockedTickets, waitingTasks] = await Promise.all([
    // Tickets created or resolved in the period.
    db.ticket.findMany({
      where: { workspaceId, OR: [{ createdAt: { gte: since } }, { resolvedAt: { gte: since } }] },
      select: { createdAt: true, workStartedAt: true, resolvedAt: true, slaDueAt: true, status: true, category: { select: { name: true } } },
    }),
    db.ticket.findMany({
      where: { workspaceId, status: { notIn: ["RESOLVED", "CLOSED"] } },
      select: { slaDueAt: true, assignees: { select: { id: true } } },
    }),
    db.membership.findMany({
      where: { workspaceId, active: true, role: { not: "REQUESTER" } },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { user: { name: "asc" } },
    }),
    db.task.findMany({
      where: { project: { workspaceId }, status: { not: "DONE" } },
      select: { storyPoints: true, assignees: { select: { id: true } } },
    }),
    db.project.findMany({
      where: { workspaceId, status: { not: "ARCHIVED" } },
      include: { sprints: { orderBy: { startDate: "asc" } } },
      orderBy: { createdAt: "asc" },
    }),
    db.ticket.findMany({
      where: { workspaceId, isBlocked: true, status: { notIn: ["RESOLVED", "CLOSED"] } },
      select: { number: true, title: true, blockedReason: true, blockedUntil: true },
    }),
    db.task.findMany({
      where: { project: { workspaceId }, status: { not: "DONE" }, blockedBy: { some: { status: { not: "DONE" } } } },
      select: {
        number: true,
        title: true,
        project: { select: { key: true } },
        blockedBy: { where: { status: { not: "DONE" } }, select: { number: true } },
      },
    }),
  ]);

  const tickets = periodTickets.map((t) => ({ ...t, category: t.category?.name ?? null }));
  const resolvedInPeriod = tickets.filter((t) => t.resolvedAt && t.resolvedAt >= since);

  const workload = members.map((m) => ({
    name: m.user.name,
    tickets: openTickets.filter((t) => t.assignees.some((a) => a.id === m.userId)).length,
    tasks: openTasks.filter((t) => t.assignees.some((a) => a.id === m.userId)).length,
    points: openTasks.filter((t) => t.assignees.some((a) => a.id === m.userId)).reduce((n, t) => n + (t.storyPoints ?? 0), 0),
  }));

  // Sprint charts: the chosen project, else the first one with sprints.
  const project =
    projects.find((p) => p.key === opts.projectKey?.toUpperCase()) ?? projects.find((p) => p.sprints.length) ?? projects[0] ?? null;
  let sprintData = null;
  if (project && project.sprints.length) {
    const sprint =
      project.sprints.find((s) => s.id === opts.sprintId) ??
      project.sprints.find((s) => sprintPhase(s, now) === "active") ??
      project.sprints.filter((s) => s.startDate <= now).at(-1) ??
      project.sprints[0];
    const tasks = await db.task.findMany({
      where: { projectId: project.id },
      select: { events: { orderBy: { createdAt: "asc" }, select: { type: true, createdAt: true, data: true } } },
    });
    sprintData = {
      sprint,
      series: sprintSeries(sprint, tasks, now),
      velocity: velocity(project.sprints, tasks, now),
    };
  }

  return {
    since,
    summary: {
      open: openTickets.length,
      overdue: openTickets.filter((t) => t.slaDueAt && t.slaDueAt < now).length,
      created: tickets.filter((t) => t.createdAt >= since).length,
      ...ticketStats(resolvedInPeriod),
    },
    byCategory: statsByCategory(tickets.filter((t) => t.createdAt >= since)),
    slaByCategory: statsByCategory(resolvedInPeriod),
    workload,
    projects: projects.map((p) => ({ key: p.key, name: p.name, sprints: p.sprints.map((s) => ({ id: s.id, name: s.name })) })),
    project: project ? { key: project.key, name: project.name } : null,
    sprintData,
    blockedTickets,
    waitingTasks,
  };
}
