import { after } from "next/server";
import { z } from "zod";
import { db } from "./db";
import { notifyUsers } from "./notifications";
import type { ActorContext } from "./context";
import { PRIORITIES } from "./tickets";
import { PROJECT_STATUSES, STORY_POINTS, TASK_STATUSES, WORK_TYPES, taskStatusLabel } from "./projects";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Projects, sprints and tasks. Every task change that matters for reporting
 * (status, story points, sprint) is written to TaskEvent so burndown and
 * cumulative-flow charts can be rebuilt from history.
 */

export class ProjectError extends Error {}

/** Tells the people on a task what changed (after the response is sent). */
function notifyTask(
  ctx: ActorContext,
  task: { id: string; number: number; title: string },
  projectKey: string,
  message: string,
  extra: string[] = [],
) {
  after(async () => {
    const people = await db.task.findUnique({
      where: { id: task.id },
      select: { reporterId: true, assignees: { select: { id: true } } },
    });
    if (!people) return;
    await notifyUsers(
      ctx.workspace.id,
      [people.reporterId, ...people.assignees.map((a) => a.id), ...extra],
      { title: `${projectKey}-${task.number} ${task.title}`, body: `${ctx.user.name}: ${message}`, path: `/projects/${projectKey}/tasks/${task.number}` },
      { exclude: ctx.user.id },
    );
  });
}

/** Requesters can view projects; everyone else can change them. */
function requireContributor(ctx: ActorContext) {
  if (ctx.role === "REQUESTER") throw new ProjectError("Requesters can view projects but not change them.");
}

const emails = z.array(z.string().trim().toLowerCase().email()).max(20);
const points = z.number().int().refine((n) => (STORY_POINTS as readonly number[]).includes(n), "Use 1, 2, 3, 5, 8, 13 or 21 points.");

export const projectInput = z.object({
  name: z.string().trim().min(2, "Name is too short").max(80),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,5}$/, "Key must be 2–6 letters or digits, starting with a letter (e.g. WEB)."),
  description: z.string().trim().max(2000).default(""),
});

export const taskInput = z.object({
  title: z.string().trim().min(2, "Title is too short").max(200),
  description: z.string().trim().max(10_000).default(""),
  status: z.enum(TASK_STATUSES).default("TODO"),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  storyPoints: points.nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
  workType: z.enum(WORK_TYPES).default("PROJECT"),
  sprintId: z.string().nullable().optional(),
  assigneeEmails: emails.optional(),
  labels: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
});

export const taskUpdateInput = taskInput.partial();

export async function findProject(ctx: ActorContext, key: string) {
  const project = await db.project.findUnique({
    where: { workspaceId_key: { workspaceId: ctx.workspace.id, key: key.toUpperCase() } },
  });
  if (!project) throw new ProjectError(`Project ${key} not found.`);
  return project;
}

export async function findTask(ctx: ActorContext, projectKey: string, number: number) {
  const project = await findProject(ctx, projectKey);
  const task = await db.task.findUnique({ where: { projectId_number: { projectId: project.id, number } } });
  if (!task) throw new ProjectError(`Task ${project.key}-${number} not found.`);
  return { project, task };
}

export async function createProject(ctx: ActorContext, raw: z.input<typeof projectInput>) {
  requireContributor(ctx);
  const data = projectInput.parse(raw);
  const exists = await db.project.findUnique({ where: { workspaceId_key: { workspaceId: ctx.workspace.id, key: data.key } } });
  if (exists) throw new ProjectError(`The key ${data.key} is already used by "${exists.name}".`);
  return db.project.create({ data: { ...data, workspaceId: ctx.workspace.id, ownerId: ctx.user.id } });
}

export async function updateProjectStatus(ctx: ActorContext, key: string, status: string) {
  requireContributor(ctx);
  const project = await findProject(ctx, key);
  return db.project.update({ where: { id: project.id }, data: { status: z.enum(PROJECT_STATUSES).parse(status) } });
}

export async function createSprint(
  ctx: ActorContext,
  key: string,
  raw: { name: string; goal?: string; startDate: string | Date; endDate: string | Date },
) {
  requireContributor(ctx);
  const project = await findProject(ctx, key);
  const data = z
    .object({
      name: z.string().trim().min(1, "Name the sprint").max(60),
      goal: z.string().trim().max(500).default(""),
      startDate: z.coerce.date(),
      endDate: z.coerce.date(),
    })
    .refine((d) => d.endDate > d.startDate, "The sprint must end after it starts.")
    .parse(raw);
  return db.sprint.create({ data: { ...data, projectId: project.id } });
}

async function resolveMembers(workspaceId: string, addresses: string[]) {
  if (addresses.length === 0) return [];
  const members = await db.membership.findMany({
    where: { workspaceId, user: { email: { in: addresses } } },
    include: { user: true },
  });
  const missing = addresses.filter((e) => !members.some((m) => m.user.email === e));
  if (missing.length) throw new ProjectError(`Not in this workspace: ${missing.join(", ")}`);
  return members.map((m) => m.user);
}

async function checkSprint(projectId: string, sprintId: string | null | undefined) {
  if (!sprintId) return;
  const sprint = await db.sprint.findFirst({ where: { id: sprintId, projectId } });
  if (!sprint) throw new ProjectError("That sprint doesn't belong to this project.");
}

/** Next position at the bottom of a column. */
async function bottomPosition(projectId: string, status: (typeof TASK_STATUSES)[number]) {
  const last = await db.task.findFirst({ where: { projectId, status }, orderBy: { position: "desc" }, select: { position: true } });
  return (last?.position ?? 0) + 1000;
}

export async function createTask(ctx: ActorContext, projectKey: string, raw: z.input<typeof taskInput>) {
  requireContributor(ctx);
  const project = await findProject(ctx, projectKey);
  const data = taskInput.parse(raw);
  await checkSprint(project.id, data.sprintId);
  const assignees = await resolveMembers(ctx.workspace.id, data.assigneeEmails ?? []);
  const position = await bottomPosition(project.id, data.status);

  const created = await db.$transaction(async (tx) => {
    const last = await tx.task.findFirst({ where: { projectId: project.id }, orderBy: { number: "desc" }, select: { number: true } });
    return tx.task.create({
      data: {
        number: (last?.number ?? 0) + 1,
        title: data.title,
        description: data.description,
        status: data.status,
        priority: data.priority,
        storyPoints: data.storyPoints ?? null,
        dueDate: data.dueDate ?? null,
        workType: data.workType,
        labels: data.labels ?? [],
        position,
        completedAt: data.status === "DONE" ? new Date() : null,
        projectId: project.id,
        sprintId: data.sprintId ?? null,
        reporterId: ctx.user.id,
        assignees: { connect: assignees.map((u) => ({ id: u.id })) },
        events: {
          create: {
            type: "created",
            actorId: ctx.user.id,
            data: { status: data.status, points: data.storyPoints ?? null, sprintId: data.sprintId ?? null },
          },
        },
      },
    });
  });
  if (assignees.length) notifyTask(ctx, created, project.key, "assigned you a new task");
  return created;
}

export async function updateTask(ctx: ActorContext, projectKey: string, number: number, raw: z.input<typeof taskUpdateInput>) {
  requireContributor(ctx);
  const { project, task } = await findTask(ctx, projectKey, number);
  const patch = taskUpdateInput.parse(raw);
  const data: Prisma.TaskUpdateInput = {};
  const events: Prisma.TaskEventCreateWithoutTaskInput[] = [];
  const actor = { connect: { id: ctx.user.id } };

  if (patch.title !== undefined) data.title = patch.title;
  if (patch.description !== undefined) data.description = patch.description;
  if (patch.priority !== undefined) data.priority = patch.priority;
  if (patch.dueDate !== undefined) data.dueDate = patch.dueDate;
  if (patch.workType !== undefined) data.workType = patch.workType;
  if (patch.labels !== undefined) data.labels = patch.labels;
  if (patch.status !== undefined && patch.status !== task.status) {
    data.status = patch.status;
    data.position = await bottomPosition(project.id, patch.status);
    data.completedAt = patch.status === "DONE" ? new Date() : null;
    events.push({ type: "status", actor, data: { from: task.status, to: patch.status } });
  }
  if (patch.storyPoints !== undefined && patch.storyPoints !== task.storyPoints) {
    data.storyPoints = patch.storyPoints;
    events.push({ type: "points", actor, data: { from: task.storyPoints, to: patch.storyPoints } });
  }
  if (patch.sprintId !== undefined && (patch.sprintId || null) !== task.sprintId) {
    await checkSprint(project.id, patch.sprintId);
    data.sprint = patch.sprintId ? { connect: { id: patch.sprintId } } : { disconnect: true };
    // Logged as scope change when a sprint gains or loses work.
    events.push({ type: "sprint", actor, data: { from: task.sprintId, to: patch.sprintId || null, points: task.storyPoints } });
  }
  let added: string[] = [];
  if (patch.assigneeEmails !== undefined) {
    const users = await resolveMembers(ctx.workspace.id, patch.assigneeEmails);
    const before = await db.task.findUnique({ where: { id: task.id }, select: { assignees: { select: { id: true } } } });
    added = users.map((u) => u.id).filter((id) => !before?.assignees.some((a) => a.id === id));
    data.assignees = { set: users.map((u) => ({ id: u.id })) };
  }
  const updated = await db.task.update({ where: { id: task.id }, data: { ...data, events: { create: events } } });
  if (patch.status !== undefined && patch.status !== task.status) {
    notifyTask(ctx, updated, project.key, `moved it to ${taskStatusLabel[patch.status]}`);
  } else if (added.length) {
    notifyTask(ctx, updated, project.key, "assigned you to this task", added);
  }
  return updated;
}

/**
 * Moves a task on the board: to a column, placed just before `beforeTaskId`
 * (or at the bottom). Uses a fractional position so only one row changes.
 */
export async function moveTask(ctx: ActorContext, taskId: string, status: (typeof TASK_STATUSES)[number], beforeTaskId: string | null) {
  requireContributor(ctx);
  const task = await db.task.findFirst({ where: { id: taskId, project: { workspaceId: ctx.workspace.id } } });
  if (!task) throw new ProjectError("Task not found.");
  z.enum(TASK_STATUSES).parse(status);

  let position: number;
  const before = beforeTaskId
    ? await db.task.findFirst({ where: { id: beforeTaskId, projectId: task.projectId, status } })
    : null;
  if (before) {
    const prev = await db.task.findFirst({
      where: { projectId: task.projectId, status, position: { lt: before.position }, id: { not: task.id } },
      orderBy: { position: "desc" },
    });
    position = prev ? (prev.position + before.position) / 2 : before.position - 1000;
  } else {
    const last = await db.task.findFirst({
      where: { projectId: task.projectId, status, id: { not: task.id } },
      orderBy: { position: "desc" },
    });
    position = (last?.position ?? 0) + 1000;
  }

  const statusChanged = status !== task.status;
  if (statusChanged) {
    const project = await db.project.findUnique({ where: { id: task.projectId }, select: { key: true } });
    if (project) notifyTask(ctx, task, project.key, `moved it to ${taskStatusLabel[status]}`);
  }
  return db.task.update({
    where: { id: task.id },
    data: {
      status,
      position,
      ...(statusChanged
        ? {
            completedAt: status === "DONE" ? new Date() : null,
            events: { create: { type: "status", actorId: ctx.user.id, data: { from: task.status, to: status } } },
          }
        : {}),
    },
  });
}

export async function addSubtask(ctx: ActorContext, projectKey: string, number: number, title: string) {
  requireContributor(ctx);
  const { task } = await findTask(ctx, projectKey, number);
  const clean = z.string().trim().min(1, "Subtask can't be empty").max(200).parse(title);
  const count = await db.subtask.count({ where: { taskId: task.id } });
  if (count >= 50) throw new ProjectError("A task can have at most 50 subtasks.");
  return db.subtask.create({ data: { title: clean, taskId: task.id, position: count } });
}

export async function toggleSubtask(ctx: ActorContext, subtaskId: string) {
  requireContributor(ctx);
  const sub = await db.subtask.findFirst({ where: { id: subtaskId, task: { project: { workspaceId: ctx.workspace.id } } } });
  if (!sub) throw new ProjectError("Subtask not found.");
  return db.subtask.update({ where: { id: sub.id }, data: { done: !sub.done } });
}

export async function deleteSubtask(ctx: ActorContext, subtaskId: string) {
  requireContributor(ctx);
  await db.subtask.deleteMany({ where: { id: subtaskId, task: { project: { workspaceId: ctx.workspace.id } } } });
}

/** Would making `taskId` wait on `blockerId` create a loop? Walks the blocker graph. */
async function createsCycle(taskId: string, blockerId: string) {
  const seen = new Set<string>();
  let frontier = [blockerId];
  while (frontier.length) {
    if (frontier.includes(taskId)) return true;
    frontier.forEach((id) => seen.add(id));
    const rows = await db.task.findMany({
      where: { id: { in: frontier } },
      select: { blockedBy: { select: { id: true } } },
    });
    frontier = rows.flatMap((r) => r.blockedBy.map((b) => b.id)).filter((id) => !seen.has(id));
  }
  return false;
}

export async function addDependency(ctx: ActorContext, projectKey: string, number: number, blockerNumber: number) {
  requireContributor(ctx);
  const { project, task } = await findTask(ctx, projectKey, number);
  if (blockerNumber === number) throw new ProjectError("A task can't wait on itself.");
  const blocker = await db.task.findUnique({ where: { projectId_number: { projectId: project.id, number: blockerNumber } } });
  if (!blocker) throw new ProjectError(`Task ${project.key}-${blockerNumber} not found.`);
  if (await createsCycle(task.id, blocker.id)) {
    throw new ProjectError(`${project.key}-${blockerNumber} already waits on ${project.key}-${number}, so this would create a loop.`);
  }
  return db.task.update({ where: { id: task.id }, data: { blockedBy: { connect: { id: blocker.id } } } });
}

export async function removeDependency(ctx: ActorContext, projectKey: string, number: number, blockerId: string) {
  requireContributor(ctx);
  const { task } = await findTask(ctx, projectKey, number);
  return db.task.update({ where: { id: task.id }, data: { blockedBy: { disconnect: { id: blockerId } } } });
}

export async function addTaskComment(ctx: ActorContext, projectKey: string, number: number, body: string) {
  const { task } = await findTask(ctx, projectKey, number);
  const clean = z.string().trim().min(1, "Comment can't be empty").max(10_000).parse(body);
  const comment = await db.taskComment.create({ data: { body: clean, taskId: task.id, authorId: ctx.user.id } });
  notifyTask(ctx, task, projectKey.toUpperCase(), `commented: ${clean.slice(0, 200)}`);
  return comment;
}

export const describeStatus = (s: (typeof TASK_STATUSES)[number]) => taskStatusLabel[s];
