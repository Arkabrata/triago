import { after } from "next/server";
import { z } from "zod";
import { db } from "./db";
import { appUrl } from "./app-url";
import type { ActorContext } from "./context";
import type { TicketEvent, TicketEventType } from "./events";
import { getAnthropicKey, notify } from "./integrations";
import { PRIORITIES, STATUSES, statusLabel } from "./tickets";
import type { Ticket } from "@/generated/prisma/client";

/**
 * The single place tickets are created and changed. The web UI, the MCP
 * server and the AI workflow all go through here, so every change is
 * validated, recorded in the activity log and sent to connectors.
 */

export class TicketError extends Error {}

export const createInput = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(200),
  description: z.string().trim().max(10_000).default(""),
  priority: z.enum(PRIORITIES).default("MEDIUM"),
});

export const updateInput = z.object({
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  /** Email of a workspace member, or null to unassign. */
  assigneeEmail: z.string().email().nullable().optional(),
});

/** Runs after the response is sent, so slow connectors never block the user. */
function emit(type: TicketEventType, ticket: Ticket, actor: string, summary: string, details?: Record<string, unknown>) {
  const event: TicketEvent = {
    type,
    workspaceId: ticket.workspaceId,
    actor,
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
  after(() => notify(event));
}

export async function findTicket(ctx: ActorContext, number: number) {
  const ticket = await db.ticket.findUnique({
    where: { workspaceId_number: { workspaceId: ctx.workspace.id, number } },
  });
  if (!ticket) throw new TicketError(`Ticket #${number} not found.`);
  return ticket;
}

export async function createTicket(ctx: ActorContext, raw: z.input<typeof createInput>) {
  const data = createInput.parse(raw);

  // Per-workspace sequential ticket numbers (#1, #2, ...).
  const ticket = await db.$transaction(async (tx) => {
    const last = await tx.ticket.findFirst({
      where: { workspaceId: ctx.workspace.id },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    return tx.ticket.create({
      data: {
        ...data,
        number: (last?.number ?? 0) + 1,
        workspaceId: ctx.workspace.id,
        reporterId: ctx.user.id,
        activities: { create: { type: "created", actorId: ctx.user.id } },
      },
    });
  });

  emit("ticket.created", ticket, ctx.user.name, `New ${ticket.priority.toLowerCase()} priority ticket`);

  if (ctx.workspace.aiTriageEnabled && (await getAnthropicKey(ctx.workspace.id))) {
    // Imported lazily so the Anthropic SDK only loads when triage is on.
    after(async () => {
      const { triageTicket } = await import("./ai/triage");
      await triageTicket(ticket.id).catch((e) => console.error("[triago] AI triage failed:", e));
    });
  }
  return ticket;
}

export async function updateTicket(ctx: ActorContext, number: number, raw: z.input<typeof updateInput>) {
  const patch = updateInput.parse(raw);
  const current = await findTicket(ctx, number);

  let assigneeId: string | null | undefined;
  if (patch.assigneeEmail === null) assigneeId = null;
  else if (patch.assigneeEmail) {
    const member = await db.membership.findFirst({
      where: { workspaceId: ctx.workspace.id, user: { email: patch.assigneeEmail.toLowerCase() } },
    });
    if (!member) throw new TicketError(`${patch.assigneeEmail} is not a member of this workspace.`);
    assigneeId = member.userId;
  }

  const changes: string[] = [];
  if (patch.status && patch.status !== current.status) changes.push(`status → ${statusLabel[patch.status]}`);
  if (patch.priority && patch.priority !== current.priority) changes.push(`priority → ${patch.priority.toLowerCase()}`);
  if (assigneeId !== undefined && assigneeId !== current.assigneeId) {
    changes.push(assigneeId ? `assigned to ${patch.assigneeEmail}` : "unassigned");
  }
  if (changes.length === 0) return current;

  const ticket = await db.ticket.update({
    where: { id: current.id },
    data: {
      status: patch.status,
      priority: patch.priority,
      assigneeId,
      activities: { create: { type: "updated", data: { changes }, actorId: ctx.user.id } },
    },
  });
  emit("ticket.updated", ticket, ctx.user.name, `Updated: ${changes.join(", ")}`);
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
  emit("ticket.commented", ticket, ctx.user.name, `New comment: ${body.slice(0, 280)}`);
  return ticket;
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
  emit("ticket.meeting", ticket, ctx.user.name, `${provider} meeting started: ${url}`);
  return ticket;
}

/** Records the AI workflow's decisions. Called by the triage workflow only. */
export async function applyTriage(
  ticketId: string,
  result: {
    priority: (typeof PRIORITIES)[number];
    labelIds: string[];
    assigneeId: string | null;
    duplicateOf: number | null;
    summary: string;
    suggestedReply: string;
  },
) {
  const ticket = await db.ticket.update({
    where: { id: ticketId },
    data: {
      priority: result.priority,
      labels: { connect: result.labelIds.map((id) => ({ id })) },
      ...(result.assigneeId ? { assigneeId: result.assigneeId } : {}),
      aiSummary: result.summary,
      aiSuggestedReply: result.suggestedReply,
      aiDuplicateOf: result.duplicateOf,
      aiTriagedAt: new Date(),
      activities: { create: { type: "ai_triaged", data: { priority: result.priority, duplicateOf: result.duplicateOf } } },
    },
  });
  const dup = result.duplicateOf ? ` Possible duplicate of #${result.duplicateOf}.` : "";
  emit("ticket.triaged", ticket, "Triago AI", `AI triage: ${result.summary}${dup}`);
  return ticket;
}
