import { after } from "next/server";
import { z } from "zod";
import { db } from "./db";
import { appUrl } from "./app-url";
import type { ActorContext } from "./context";
import type { TicketEvent, TicketEventType } from "./events";
import { getAnthropicKey, notify } from "./integrations";
import { managerIds, notifyUsers } from "./notifications";
import { PRIORITIES, STATUSES, isDone, statusLabel, type Status } from "./tickets";
import type { Prisma, Ticket } from "@/generated/prisma/client";

/**
 * The single place tickets are created and changed. The web UI, the MCP
 * server and the AI workflow all go through here, so every change is
 * validated, time-tracked, recorded in the activity log and sent to connectors.
 */

export class TicketError extends Error {}

const emails = z.array(z.string().trim().toLowerCase().email()).max(20);

export const createInput = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(200),
  description: z.string().trim().max(10_000).default(""),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
  /** Category id or name. */
  category: z.string().trim().optional(),
  assigneeEmails: emails.optional(),
  approverEmail: z.string().trim().toLowerCase().email().nullable().optional(),
});

export const updateInput = z.object({
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  category: z.string().trim().nullable().optional(),
  /** Replaces the full assignee list. */
  assigneeEmails: emails.optional(),
  approverEmail: z.string().trim().toLowerCase().email().nullable().optional(),
  isBlocked: z.boolean().optional(),
  blockedReason: z.string().trim().max(500).nullable().optional(),
  blockedUntil: z.coerce.date().nullable().optional(),
  committedStartAt: z.coerce.date().nullable().optional(),
});

const canManageTickets = (ctx: ActorContext) => ctx.role === "ADMIN" || ctx.role === "TEAM_LEAD";

/**
 * Which tickets this person may see. Employees (requesters) see only tickets
 * they raised or are the approver on; everyone else sees the whole workspace.
 */
export function visibleTickets(ctx: ActorContext): Prisma.TicketWhereInput {
  const base: Prisma.TicketWhereInput = { workspaceId: ctx.workspace.id };
  if (ctx.role !== "REQUESTER") return base;
  return { ...base, OR: [{ reporterId: ctx.user.id }, { approverId: ctx.user.id }] };
}

type Actor = { id: string | null; name: string };

/**
 * Runs after the response is sent, so slow connectors never block the user:
 * posts to Slack/Teams/webhooks and notifies the people involved (in-app,
 * email, push). The person who made the change isn't notified about it.
 */
function emit(type: TicketEventType, ticket: Ticket, actor: Actor, summary: string, details?: Record<string, unknown>) {
  const event: TicketEvent = {
    type,
    workspaceId: ticket.workspaceId,
    actor: actor.name,
    summary,
    details,
    ticket: {
      number: ticket.number,
      title: ticket.title,
      status: ticket.status,
      priority: ticket.priority,
      url: appUrl(`/tickets/${ticket.number}`),
    },
  };
  after(async () => {
    await notify(event);
    const people = await db.ticket.findUnique({
      where: { id: ticket.id },
      select: { reporterId: true, approverId: true, assignees: { select: { id: true } } },
    });
    if (!people) return;
    const assignees = people.assignees.map((a) => a.id);
    const recipients =
      type === "ticket.created"
        ? // New work goes to whoever it's assigned to, or to the managers who triage the queue.
          assignees.length ? assignees : await managerIds(ticket.workspaceId)
        : [people.reporterId, people.approverId, ...assignees];
    await notifyUsers(
      ticket.workspaceId,
      recipients,
      { title: `#${ticket.number} ${ticket.title}`, body: `${actor.name}: ${summary}`, path: `/tickets/${ticket.number}` },
      { exclude: actor.id },
    );
  });
}

export async function findTicket(ctx: ActorContext, number: number) {
  const ticket = await db.ticket.findFirst({ where: { ...visibleTickets(ctx), number } });
  if (!ticket) throw new TicketError(`Ticket #${number} not found.`);
  return ticket;
}

async function resolveCategory(workspaceId: string, idOrName: string) {
  const category = await db.category.findFirst({
    where: {
      workspaceId,
      active: true,
      OR: [{ id: idOrName }, { name: { equals: idOrName, mode: "insensitive" } }],
    },
  });
  if (!category) throw new TicketError(`Unknown category "${idOrName}".`);
  return category;
}

async function resolveMembers(workspaceId: string, addresses: string[]) {
  if (addresses.length === 0) return [];
  const members = await db.membership.findMany({
    where: { workspaceId, user: { email: { in: addresses } } },
    include: { user: true },
  });
  const missing = addresses.filter((e) => !members.some((m) => m.user.email === e));
  if (missing.length) throw new TicketError(`Not in this workspace: ${missing.join(", ")}`);
  return members.map((m) => m.user);
}

export async function createTicket(ctx: ActorContext, raw: z.input<typeof createInput>) {
  const data = createInput.parse(raw);
  const ws = ctx.workspace.id;
  const category = data.category ? await resolveCategory(ws, data.category) : null;
  const assignees = await resolveMembers(ws, data.assigneeEmails ?? []);
  const approver = data.approverEmail ? (await resolveMembers(ws, [data.approverEmail]))[0] : null;
  const now = new Date();

  // Per-workspace sequential ticket numbers (#1, #2, ...).
  const ticket = await db.$transaction(async (tx) => {
    const last = await tx.ticket.findFirst({
      where: { workspaceId: ws },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    return tx.ticket.create({
      data: {
        title: data.title,
        description: data.description,
        priority: data.priority,
        number: (last?.number ?? 0) + 1,
        workspaceId: ws,
        reporterId: ctx.user.id,
        createdAt: now,
        status: assignees.length ? "ASSIGNED" : "OPEN",
        categoryId: category?.id,
        slaDueAt: category ? new Date(now.getTime() + category.slaHours * 3_600_000) : null,
        assignees: { connect: assignees.map((u) => ({ id: u.id })) },
        approverId: approver?.id,
        activities: { create: { type: "created", actorId: ctx.user.id } },
      },
    });
  });

  emit("ticket.created", ticket, { id: ctx.user.id, name: ctx.user.name }, `New ${ticket.priority.toLowerCase()} priority ticket${category ? ` (${category.name})` : ""}`);

  if (ctx.workspace.aiTriageEnabled && (await getAnthropicKey(ws))) {
    // Imported lazily so the Anthropic SDK only loads when triage is on.
    after(async () => {
      const { triageTicket } = await import("./ai/triage");
      await triageTicket(ticket.id).catch((e) => console.error("[triago] AI triage failed:", e));
    });
  }
  return ticket;
}

/** Applies the time-tracking rules for a status change. */
function statusSideEffects(current: Ticket, next: Status, now: Date): Prisma.TicketUpdateInput {
  const out: Prisma.TicketUpdateInput = {};
  // The first real start of work is captured once and never changed.
  if (next === "IN_PROGRESS" && !current.workStartedAt) out.workStartedAt = now;
  if (isDone(next) && !isDone(current.status)) out.resolvedAt = now;
  if (next === "REOPENED" || (!isDone(next) && isDone(current.status))) out.resolvedAt = null;
  return out;
}

export async function updateTicket(ctx: ActorContext, number: number, raw: z.input<typeof updateInput>) {
  const patch = updateInput.parse(raw);
  const current = await db.ticket.findFirst({
    where: { ...visibleTickets(ctx), number },
    include: { assignees: true, approver: true, category: true },
  });
  if (!current) throw new TicketError(`Ticket #${number} not found.`);
  if (ctx.role === "REQUESTER") {
    // Employees can name an approver on their own request; the team handles the rest.
    const changed = Object.entries(patch).filter(([k, v]) => v !== undefined && k !== "approverEmail");
    if (changed.length) throw new TicketError("Only the support team can change a ticket's status, priority or assignees.");
  }
  if (patch.committedStartAt !== undefined && !canManageTickets(ctx)) {
    throw new TicketError("Only admins and team leads can set the committed start.");
  }

  const now = new Date();
  const data: Prisma.TicketUpdateInput = {};
  const changes: string[] = [];

  let status = patch.status;
  if (patch.assigneeEmails) {
    const users = await resolveMembers(ctx.workspace.id, patch.assigneeEmails);
    const before = current.assignees.map((u) => u.id).sort().join();
    const after_ = users.map((u) => u.id).sort().join();
    if (before !== after_) {
      data.assignees = { set: users.map((u) => ({ id: u.id })) };
      changes.push(users.length ? `assigned to ${users.map((u) => u.name).join(", ")}` : "unassigned");
      // Assigning an open ticket moves it to Assigned, unless a different status was chosen explicitly.
      const statusUnchanged = !status || status === current.status;
      if (statusUnchanged && users.length && (current.status === "OPEN" || current.status === "REOPENED")) status = "ASSIGNED";
    }
  }
  if (status && status !== current.status) {
    Object.assign(data, { status }, statusSideEffects(current, status, now));
    changes.push(`status → ${statusLabel[status]}`);
  }
  if (patch.priority && patch.priority !== current.priority) {
    data.priority = patch.priority;
    changes.push(`priority → ${patch.priority.toLowerCase()}`);
  }
  if (patch.category !== undefined) {
    const category = patch.category ? await resolveCategory(ctx.workspace.id, patch.category) : null;
    if ((category?.id ?? null) !== current.categoryId) {
      data.category = category ? { connect: { id: category.id } } : { disconnect: true };
      // The SLA clock always runs from creation, using the new category's window.
      data.slaDueAt = category ? new Date(current.createdAt.getTime() + category.slaHours * 3_600_000) : null;
      changes.push(`category → ${category?.name ?? "none"}`);
    }
  }
  if (patch.approverEmail !== undefined) {
    const approver = patch.approverEmail ? (await resolveMembers(ctx.workspace.id, [patch.approverEmail]))[0] : null;
    if ((approver?.id ?? null) !== current.approverId) {
      data.approver = approver ? { connect: { id: approver.id } } : { disconnect: true };
      changes.push(approver ? `approver → ${approver.name}` : "approver removed");
    }
  }
  if (patch.isBlocked !== undefined && patch.isBlocked !== current.isBlocked) {
    data.isBlocked = patch.isBlocked;
    changes.push(patch.isBlocked ? `blocked${patch.blockedReason ? `: ${patch.blockedReason}` : ""}` : "unblocked");
  }
  if (patch.isBlocked === false) {
    data.blockedReason = null;
    data.blockedUntil = null;
  } else {
    if (patch.blockedReason !== undefined) data.blockedReason = patch.blockedReason || null;
    if (patch.blockedUntil !== undefined) data.blockedUntil = patch.blockedUntil;
  }
  if (patch.committedStartAt !== undefined && patch.committedStartAt?.getTime() !== current.committedStartAt?.getTime()) {
    data.committedStartAt = patch.committedStartAt;
    changes.push(patch.committedStartAt ? `committed start → ${patch.committedStartAt.toISOString().slice(0, 16).replace("T", " ")}` : "committed start cleared");
  }

  if (changes.length === 0 && Object.keys(data).length === 0) return current;

  const ticket = await db.ticket.update({
    where: { id: current.id },
    data: {
      ...data,
      ...(changes.length ? { activities: { create: { type: "updated", data: { changes }, actorId: ctx.user.id } } } : {}),
    },
  });
  if (changes.length) emit("ticket.updated", ticket, { id: ctx.user.id, name: ctx.user.name }, `Updated: ${changes.join(", ")}`);
  return ticket;
}

export async function addComment(ctx: ActorContext, number: number, rawBody: string) {
  const body = z.string().trim().min(1, "Comment can't be empty").max(10_000).parse(rawBody);
  const current = await findTicket(ctx, number);
  const ticket = await db.ticket.update({
    where: { id: current.id },
    data: {
      comments: { create: { body, authorId: ctx.user.id } },
      activities: { create: { type: "commented", actorId: ctx.user.id } },
    },
  });
  emit("ticket.commented", ticket, { id: ctx.user.id, name: ctx.user.name }, `New comment: ${body.slice(0, 280)}`);
  return ticket;
}

export const ATTACHMENT_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf"];
export const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;

export async function addAttachment(ctx: ActorContext, number: number, file: File) {
  if (!file || file.size === 0) throw new TicketError("Choose a file to upload.");
  if (file.size > MAX_ATTACHMENT_BYTES) throw new TicketError("Files must be 2 MB or smaller.");
  if (!ATTACHMENT_TYPES.includes(file.type)) throw new TicketError("Only PNG, JPEG, GIF, WebP images and PDFs are allowed.");
  const current = await findTicket(ctx, number);
  const filename = file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "file";
  await db.ticket.update({
    where: { id: current.id },
    data: {
      attachments: {
        create: {
          filename,
          contentType: file.type,
          size: file.size,
          data: Buffer.from(await file.arrayBuffer()),
          uploaderId: ctx.user.id,
        },
      },
      activities: { create: { type: "attached", data: { filename }, actorId: ctx.user.id } },
    },
  });
}

const MEETING_HOSTS = ["zoom.us", "meet.google.com", "teams.microsoft.com", "teams.live.com"];

export async function setMeetingUrl(ctx: ActorContext, number: number, rawUrl: string, provider: string) {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    throw new TicketError("Enter a valid meeting link.");
  }
  if (url.protocol !== "https:" || !MEETING_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`))) {
    throw new TicketError("Use a Zoom, Google Meet or Microsoft Teams meeting link.");
  }
  const current = await findTicket(ctx, number);
  const ticket = await db.ticket.update({
    where: { id: current.id },
    data: {
      meetingUrl: url.toString(),
      activities: { create: { type: "meeting", data: { provider, url: url.toString() }, actorId: ctx.user.id } },
    },
  });
  emit("ticket.meeting", ticket, { id: ctx.user.id, name: ctx.user.name }, `${provider} meeting started: ${url}`);
  return ticket;
}

/** Records the AI workflow's decisions. Called by the triage workflow only. */
export async function applyTriage(
  ticketId: string,
  result: {
    priority: (typeof PRIORITIES)[number];
    labelIds: string[];
    categoryId: string | null;
    assigneeId: string | null;
    duplicateOf: number | null;
    summary: string;
    suggestedReply: string;
  },
) {
  const current = await db.ticket.findUniqueOrThrow({ where: { id: ticketId }, include: { category: true } });
  const category = result.categoryId ? await db.category.findUnique({ where: { id: result.categoryId } }) : null;
  const ticket = await db.ticket.update({
    where: { id: ticketId },
    data: {
      priority: result.priority,
      labels: { connect: result.labelIds.map((id) => ({ id })) },
      ...(category && !current.categoryId
        ? { categoryId: category.id, slaDueAt: new Date(current.createdAt.getTime() + category.slaHours * 3_600_000) }
        : {}),
      ...(result.assigneeId
        ? { assignees: { connect: { id: result.assigneeId } }, ...(current.status === "OPEN" ? { status: "ASSIGNED" as const } : {}) }
        : {}),
      aiSummary: result.summary,
      aiSuggestedReply: result.suggestedReply,
      aiDuplicateOf: result.duplicateOf,
      aiTriagedAt: new Date(),
      activities: { create: { type: "ai_triaged", data: { priority: result.priority, duplicateOf: result.duplicateOf } } },
    },
  });
  const dup = result.duplicateOf ? ` Possible duplicate of #${result.duplicateOf}.` : "";
  emit("ticket.triaged", ticket, { id: null, name: "Triago AI" }, `AI triage: ${result.summary}${dup}`);
  return ticket;
}
