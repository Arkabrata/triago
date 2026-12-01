import type { TicketPriority, TicketStatus } from "@/generated/prisma/client";

export type TicketEventType =
  | "ticket.created"
  | "ticket.updated"
  | "ticket.commented"
  | "ticket.triaged"
  | "ticket.meeting";

/** Payload sent to every connector (Slack, Teams, webhooks). */
export type TicketEvent = {
  type: TicketEventType;
  workspaceId: string;
  actor: string;
  ticket: {
    number: number;
    title: string;
    status: TicketStatus;
    priority: TicketPriority;
    url: string;
  };
  /** Short human-readable description of what happened. */
  summary: string;
  details?: Record<string, unknown>;
};
