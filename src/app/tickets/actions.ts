"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { createTicketSchema, STATUSES } from "@/lib/tickets";

export type FormState = { error?: string };

export async function createTicket(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = createTicketSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const { user, workspace } = await getCurrentContext();

  // Per-workspace sequential ticket numbers (#1, #2, ...).
  const ticket = await db.$transaction(async (tx) => {
    const last = await tx.ticket.findFirst({
      where: { workspaceId: workspace.id },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    return tx.ticket.create({
      data: {
        ...parsed.data,
        number: (last?.number ?? 0) + 1,
        workspaceId: workspace.id,
        reporterId: user.id,
        activities: { create: { type: "created", actorId: user.id } },
      },
    });
  });

  revalidatePath("/tickets");
  redirect(`/tickets/${ticket.number}`);
}

export async function updateStatus(ticketId: string, formData: FormData) {
  const status = z.enum(STATUSES).parse(formData.get("status"));
  const { user, workspace } = await getCurrentContext();

  const ticket = await db.ticket.update({
    where: { id: ticketId, workspaceId: workspace.id },
    data: {
      status,
      activities: { create: { type: "status_changed", data: { status }, actorId: user.id } },
    },
  });

  revalidatePath("/tickets");
  revalidatePath(`/tickets/${ticket.number}`);
}

export async function addComment(ticketId: string, formData: FormData) {
  const body = z.string().trim().min(1).max(10_000).parse(formData.get("body"));
  const { user, workspace } = await getCurrentContext();

  const ticket = await db.ticket.update({
    where: { id: ticketId, workspaceId: workspace.id },
    data: {
      comments: { create: { body, authorId: user.id } },
      activities: { create: { type: "commented", actorId: user.id } },
    },
  });

  revalidatePath(`/tickets/${ticket.number}`);
}
