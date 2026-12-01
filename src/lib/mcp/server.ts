import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { db } from "../db";
import { appUrl } from "../app-url";
import type { ActorContext } from "../context";
import * as tickets from "../ticket-service";
import { PRIORITIES, STATUSES } from "../tickets";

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
  status: string;
  priority: string;
  assignee?: { name: string; email: string } | null;
  labels?: { name: string }[];
  updatedAt: Date;
}) {
  return {
    number: t.number,
    title: t.title,
    status: t.status,
    priority: t.priority,
    assignee: t.assignee ? `${t.assignee.name} <${t.assignee.email}>` : null,
    labels: t.labels?.map((l) => l.name) ?? [],
    updatedAt: t.updatedAt.toISOString(),
    url: appUrl(`/tickets/${t.number}`),
  };
}

/** Builds an MCP server whose tools act as the token's user inside their workspace. */
export function createMcpServer(ctx: ActorContext) {
  const server = new McpServer(
    { name: "triago", title: "Triago", version: "0.2.0", websiteUrl: appUrl() },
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
        limit: z.number().int().min(1).max(100).default(20),
      },
      annotations: { readOnlyHint: true },
    },
    safe(async ({ status, priority, query, limit }) => {
      const rows = await db.ticket.findMany({
        where: {
          workspaceId: ws,
          status,
          priority,
          ...(query
            ? {
                OR: [
                  { title: { contains: query, mode: "insensitive" } },
                  { description: { contains: query, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: { assignee: true, labels: true },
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
      const t = await db.ticket.findUnique({
        where: { workspaceId_number: { workspaceId: ws, number } },
        include: {
          assignee: true,
          reporter: true,
          labels: true,
          comments: { include: { author: true }, orderBy: { createdAt: "asc" } },
        },
      });
      if (!t) throw new Error(`Ticket #${number} not found.`);
      return json({
        ...ticketSummary(t),
        description: t.description,
        reporter: `${t.reporter.name} <${t.reporter.email}>`,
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
      },
    },
    safe(async (input) => {
      const t = await tickets.createTicket(ctx, input);
      return json({ created: true, number: t.number, url: appUrl(`/tickets/${t.number}`) });
    }),
  );

  server.registerTool(
    "update_ticket",
    {
      title: "Update ticket",
      description: "Change a ticket's status, priority or assignee. Pass assignee_email: null to unassign.",
      inputSchema: {
        number: z.number().int(),
        status: z.enum(STATUSES).optional(),
        priority: z.enum(PRIORITIES).optional(),
        assignee_email: z.string().email().nullable().optional(),
      },
      annotations: { idempotentHint: true },
    },
    safe(async ({ number, status, priority, assignee_email }) => {
      const t = await tickets.updateTicket(ctx, number, { status, priority, assigneeEmail: assignee_email });
      return json({ updated: true, number: t.number, status: t.status, priority: t.priority });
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
      const members = await db.membership.findMany({ where: { workspaceId: ws }, include: { user: true } });
      return json(members.map((m) => ({ name: m.user.name, email: m.user.email, role: m.role })));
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
          workspaceId: ws,
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { description: { contains: query, mode: "insensitive" } },
          ],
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
      const t = await db.ticket.findUnique({
        where: { workspaceId_number: { workspaceId: ws, number } },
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
