import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { db } from "../db";
import { appUrl } from "../app-url";
import type { ActorContext } from "../context";
import * as tickets from "../ticket-service";
import * as projects from "../project-service";
import { STORY_POINTS, TASK_STATUSES, WORK_TYPES, taskKey } from "../projects";
import { PRIORITIES, STATUSES, formatHours, slaLabel, slaState, ticketTimes, type Status } from "../tickets";

const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });

const fail = (error: unknown) => ({
  isError: true,
  content: [
    {
      type: "text" as const,
      text: error instanceof z.ZodError ? error.issues.map((i) => i.message).join("; ") : String((error as Error)?.message ?? error),
    },
  ],
});

/** Wraps a tool handler so validation and lookup errors come back as tool errors, not crashes. */
function safe<A>(fn: (args: A) => Promise<ReturnType<typeof json>>) {
  return async (args: A) => {
    try {
      return await fn(args);
    } catch (error) {
      return fail(error);
    }
  };
}

function ticketSummary(t: {
  number: number;
  title: string;
  status: Status;
  priority: string;
  assignees?: { name: string; email: string }[];
  labels?: { name: string }[];
  category?: { name: string } | null;
  isBlocked: boolean;
  slaDueAt: Date | null;
  createdAt: Date;
  resolvedAt: Date | null;
  updatedAt: Date;
}) {
  return {
    number: t.number,
    title: t.title,
    status: t.status,
    priority: t.priority,
    category: t.category?.name ?? null,
    assignees: t.assignees?.map((a) => `${a.name} <${a.email}>`) ?? [],
    labels: t.labels?.map((l) => l.name) ?? [],
    blocked: t.isBlocked,
    sla: slaLabel[slaState(t)],
    slaDueAt: t.slaDueAt?.toISOString() ?? null,
    updatedAt: t.updatedAt.toISOString(),
    url: appUrl(`/tickets/${t.number}`),
  };
}

/** Builds an MCP server whose tools act as the token's user inside their workspace. */
export function createMcpServer(ctx: ActorContext) {
  const server = new McpServer(
    { name: "triago", title: "Triago", version: "1.0.0", websiteUrl: appUrl() },
    {
      instructions:
        "Triago is a ticketing tool. Use these tools to find, read, create and update support tickets in the user's workspace. Tickets are identified by their number (#12).",
    },
  );
  const ws = ctx.workspace.id;

  server.registerTool(
    "list_tickets",
    {
      title: "List tickets",
      description: "List tickets, newest activity first. Optionally filter by status, priority or a text query.",
      inputSchema: {
        status: z.enum(STATUSES).optional(),
        priority: z.enum(PRIORITIES).optional(),
        query: z.string().optional().describe("Text to search for in titles and descriptions"),
        overdue: z.boolean().optional().describe("Only open tickets past their SLA deadline"),
        limit: z.number().int().min(1).max(100).default(20),
      },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ status, priority, query, overdue, limit }) => {
      const rows = await db.ticket.findMany({
        where: {
          ...tickets.visibleTickets(ctx),
          status,
          priority,
          ...(overdue ? { slaDueAt: { lt: new Date() }, status: { notIn: ["RESOLVED", "CLOSED"] } } : {}),
          // Wrapped in AND so it can't overwrite the visibility OR above.
          ...(query
            ? {
                AND: [
                  {
                    OR: [
                      { title: { contains: query, mode: "insensitive" } },
                      { description: { contains: query, mode: "insensitive" } },
                    ],
                  },
                ],
              }
            : {}),
        },
        include: { assignees: true, labels: true, category: true },
        orderBy: { updatedAt: "desc" },
        take: limit,
      });
      return json(rows.map(ticketSummary));
    }),
  );

  server.registerTool(
    "get_ticket",
    {
      title: "Get ticket",
      description: "Get one ticket with its description, comments and AI triage notes.",
      inputSchema: { number: z.number().int().describe("Ticket number, e.g. 12") },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ number }) => {
      const t = await db.ticket.findFirst({
        where: { ...tickets.visibleTickets(ctx), number },
        include: {
          assignees: true,
          reporter: true,
          approver: true,
          category: true,
          labels: true,
          comments: { include: { author: true }, orderBy: { createdAt: "asc" } },
        },
      });
      if (!t) throw new Error(`Ticket #${number} not found.`);
      return json({
        ...ticketSummary(t),
        description: t.description,
        reporter: `${t.reporter.name} <${t.reporter.email}>`,
        approver: t.approver ? `${t.approver.name} <${t.approver.email}>` : null,
        blockedReason: t.blockedReason,
        timeTracking: Object.fromEntries(Object.entries(ticketTimes(t)).map(([k, v]) => [k, formatHours(v)])),
        meetingUrl: t.meetingUrl,
        ai: t.aiTriagedAt
          ? { summary: t.aiSummary, suggestedReply: t.aiSuggestedReply, possibleDuplicateOf: t.aiDuplicateOf }
          : null,
        comments: t.comments.map((c) => ({ author: c.author.name, body: c.body, at: c.createdAt.toISOString() })),
      });
    }),
  );

  server.registerTool(
    "create_ticket",
    {
      title: "Create ticket",
      description: "Create a new ticket. AI triage and connected notifications run automatically.",
      inputSchema: {
        title: z.string().min(3).max(200),
        description: z.string().max(10_000).default(""),
        priority: z.enum(PRIORITIES).default("MEDIUM"),
        category: z.string().optional().describe("Category name; see list_categories"),
        assignee_emails: z.array(z.string().email()).optional(),
      },
    },
    safe(async ({ assignee_emails, ...input }) => {
      const t = await tickets.createTicket(ctx, { ...input, assigneeEmails: assignee_emails });
      return json({ created: true, number: t.number, url: appUrl(`/tickets/${t.number}`) });
    }),
  );

  server.registerTool(
    "update_ticket",
    {
      title: "Update ticket",
      description:
        "Change a ticket's status, priority, category, assignees (replaces the list; [] to unassign), approver, or blocked state.",
      inputSchema: {
        number: z.number().int(),
        status: z.enum(STATUSES).optional(),
        priority: z.enum(PRIORITIES).optional(),
        category: z.string().nullable().optional(),
        assignee_emails: z.array(z.string().email()).optional(),
        approver_email: z.string().email().nullable().optional(),
        blocked: z.boolean().optional(),
        blocked_reason: z.string().max(500).optional(),
      },
      annotations: { idempotentHint: true },
    },
    safe(async ({ number, status, priority, category, assignee_emails, approver_email, blocked, blocked_reason }) => {
      const t = await tickets.updateTicket(ctx, number, {
        status,
        priority,
        category,
        assigneeEmails: assignee_emails,
        approverEmail: approver_email,
        isBlocked: blocked,
        blockedReason: blocked_reason,
      });
      return json({ updated: true, number: t.number, status: t.status, priority: t.priority });
    }),
  );

  server.registerTool(
    "list_categories",
    {
      title: "List categories",
      description: "List ticket categories and their SLA (hours to resolve).",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    safe(async () => {
      const rows = await db.category.findMany({ where: { workspaceId: ws, active: true }, orderBy: { name: "asc" } });
      return json(rows.map((c) => ({ name: c.name, slaHours: c.slaHours })));
    }),
  );

  server.registerTool(
    "add_comment",
    {
      title: "Add comment",
      description: "Add a comment to a ticket.",
      inputSchema: { number: z.number().int(), body: z.string().min(1).max(10_000) },
    },
    safe(async ({ number, body }) => {
      await tickets.addComment(ctx, number, body);
      return json({ commented: true, number });
    }),
  );

  server.registerTool(
    "list_members",
    {
      title: "List workspace members",
      description: "List people in the workspace and their roles, for assigning tickets.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    safe(async () => {
      const members = await db.membership.findMany({
        where: { workspaceId: ws, active: true },
        include: { user: true, department: true },
      });
      return json(
        members.map((m) => ({ name: m.user.name, email: m.user.email, role: m.role, department: m.department?.name ?? null, skills: m.skills })),
      );
    }),
  );

  server.registerTool(
    "list_projects",
    {
      title: "List projects",
      description: "List projects with their key, status and task counts by board column.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    safe(async () => {
      const rows = await db.project.findMany({
        where: { workspaceId: ws },
        include: { owner: true, tasks: { select: { status: true } }, sprints: { orderBy: { startDate: "asc" } } },
        orderBy: { createdAt: "asc" },
      });
      return json(
        rows.map((p) => ({
          key: p.key,
          name: p.name,
          status: p.status,
          owner: p.owner.name,
          tasks: Object.fromEntries(TASK_STATUSES.map((st) => [st, p.tasks.filter((t) => t.status === st).length])),
          sprints: p.sprints.map((sp) => ({ id: sp.id, name: sp.name, start: sp.startDate.toISOString().slice(0, 10), end: sp.endDate.toISOString().slice(0, 10) })),
          url: appUrl(`/projects/${p.key}`),
        })),
      );
    }),
  );

  server.registerTool(
    "list_tasks",
    {
      title: "List tasks",
      description: "List a project's tasks, optionally filtered by board column or sprint id.",
      inputSchema: {
        project: z.string().describe("Project key, e.g. WEB"),
        status: z.enum(TASK_STATUSES).optional(),
        sprint_id: z.string().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ project, status, sprint_id }) => {
      const p = await projects.findProject(ctx, project);
      const rows = await db.task.findMany({
        where: { projectId: p.id, status, ...(sprint_id ? { sprintId: sprint_id } : {}) },
        include: { assignees: true, sprint: true, subtasks: { select: { done: true } }, blockedBy: { select: { number: true, status: true } } },
        orderBy: [{ status: "asc" }, { position: "asc" }],
      });
      return json(
        rows.map((t) => ({
          id: taskKey(p.key, t.number),
          title: t.title,
          status: t.status,
          priority: t.priority,
          points: t.storyPoints,
          sprint: t.sprint?.name ?? null,
          assignees: t.assignees.map((a) => a.name),
          subtasks: `${t.subtasks.filter((x) => x.done).length}/${t.subtasks.length}`,
          waitingOn: t.blockedBy.filter((b) => b.status !== "DONE").map((b) => taskKey(p.key, b.number)),
          dueDate: t.dueDate?.toISOString().slice(0, 10) ?? null,
        })),
      );
    }),
  );

  server.registerTool(
    "create_task",
    {
      title: "Create task",
      description: "Add a task to a project board.",
      inputSchema: {
        project: z.string().describe("Project key, e.g. WEB"),
        title: z.string().min(2).max(200),
        description: z.string().max(10_000).default(""),
        status: z.enum(TASK_STATUSES).default("TODO"),
        priority: z.enum(PRIORITIES).default("MEDIUM"),
        story_points: z.number().int().optional().describe(`One of ${STORY_POINTS.join(", ")}`),
        work_type: z.enum(WORK_TYPES).default("PROJECT"),
        sprint_id: z.string().optional(),
        assignee_emails: z.array(z.string().email()).optional(),
      },
    },
    safe(async ({ project, story_points, work_type, sprint_id, assignee_emails, ...rest }) => {
      const t = await projects.createTask(ctx, project, {
        ...rest,
        storyPoints: story_points,
        workType: work_type,
        sprintId: sprint_id,
        assigneeEmails: assignee_emails,
      });
      return json({ created: true, id: taskKey(project.toUpperCase(), t.number), url: appUrl(`/projects/${project.toUpperCase()}/tasks/${t.number}`) });
    }),
  );

  server.registerTool(
    "update_task",
    {
      title: "Update task",
      description: "Move a task to another column or change its points, priority, sprint (null for backlog) or assignees.",
      inputSchema: {
        project: z.string(),
        number: z.number().int(),
        status: z.enum(TASK_STATUSES).optional(),
        priority: z.enum(PRIORITIES).optional(),
        story_points: z.number().int().nullable().optional(),
        sprint_id: z.string().nullable().optional(),
        assignee_emails: z.array(z.string().email()).optional(),
      },
      annotations: { idempotentHint: true },
    },
    safe(async ({ project, number, story_points, sprint_id, assignee_emails, ...rest }) => {
      const t = await projects.updateTask(ctx, project, number, {
        ...rest,
        storyPoints: story_points,
        sprintId: sprint_id,
        assigneeEmails: assignee_emails,
      });
      return json({ updated: true, id: taskKey(project.toUpperCase(), t.number), status: t.status });
    }),
  );

  // `search` and `fetch` follow the shape ChatGPT connectors and deep research expect.
  server.registerTool(
    "search",
    {
      title: "Search tickets",
      description: "Search tickets by text. Returns ids that can be passed to fetch.",
      inputSchema: { query: z.string() },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ query }) => {
      const rows = await db.ticket.findMany({
        where: {
          ...tickets.visibleTickets(ctx),
          AND: [{ OR: [
            { title: { contains: query, mode: "insensitive" } },
            { description: { contains: query, mode: "insensitive" } },
          ] }],
        },
        orderBy: { updatedAt: "desc" },
        take: 20,
      });
      return json({
        results: rows.map((t) => ({ id: String(t.number), title: `#${t.number} ${t.title}`, url: appUrl(`/tickets/${t.number}`) })),
      });
    }),
  );

  server.registerTool(
    "fetch",
    {
      title: "Fetch ticket",
      description: "Fetch the full text of a ticket by the id returned from search.",
      inputSchema: { id: z.string() },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ id }) => {
      const number = Number(id.replace(/^#/, ""));
      const t = await db.ticket.findFirst({
        where: { ...tickets.visibleTickets(ctx), number },
        include: { comments: { include: { author: true }, orderBy: { createdAt: "asc" } } },
      });
      if (!t) throw new Error(`Ticket ${id} not found.`);
      const text = [
        t.description,
        ...t.comments.map((c) => `\n${c.author.name}: ${c.body}`),
      ].join("\n");
      return json({
        id: String(t.number),
        title: `#${t.number} ${t.title}`,
        text,
        url: appUrl(`/tickets/${t.number}`),
        metadata: { status: t.status, priority: t.priority },
      });
    }),
  );

  return server;
}
