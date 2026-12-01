"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { getCurrentContext } from "@/lib/session";
import * as tickets from "@/lib/ticket-service";
import { getAnthropicKey, getIntegration } from "@/lib/integrations";
import { createZoomMeeting } from "@/lib/integrations/zoom";

export type FormState = { error?: string };

function message(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message ?? "Invalid input";
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}

function refresh(number: number) {
  revalidatePath("/tickets");
  revalidatePath(`/tickets/${number}`);
}

export async function createTicket(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  let number: number;
  try {
    const ticket = await tickets.createTicket(ctx, {
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      priority: String(formData.get("priority") ?? "MEDIUM") as "MEDIUM",
      category: String(formData.get("category") ?? "") || undefined,
    });
    number = ticket.number;
  } catch (error) {
    return { error: message(error) };
  }
  revalidatePath("/tickets");
  redirect(`/tickets/${number}`);
}

const optionalString = (v: FormDataEntryValue | null) => (v === null ? undefined : String(v));
const optionalDate = (v: FormDataEntryValue | null) => (v === null ? undefined : v === "" ? null : new Date(String(v)));

export async function updateTicket(number: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    const approver = optionalString(formData.get("approver"));
    await tickets.updateTicket(ctx, number, {
      status: (formData.get("status") as "OPEN") || undefined,
      priority: (formData.get("priority") as "MEDIUM") || undefined,
      category: formData.has("category") ? String(formData.get("category")) || null : undefined,
      assigneeEmails: formData.has("assigneesPresent") ? formData.getAll("assignees").map(String) : undefined,
      approverEmail: approver === undefined ? undefined : approver || null,
      ...(formData.has("blockedPresent")
        ? {
            isBlocked: formData.get("isBlocked") === "on",
            blockedReason: optionalString(formData.get("blockedReason")),
            blockedUntil: optionalDate(formData.get("blockedUntil")),
          }
        : {}),
      ...(formData.has("committedStartAt") ? { committedStartAt: optionalDate(formData.get("committedStartAt")) } : {}),
    });
  } catch (error) {
    return { error: message(error) };
  }
  refresh(number);
  return {};
}

export async function uploadAttachment(number: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    await tickets.addAttachment(ctx, number, formData.get("file") as File);
  } catch (error) {
    return { error: message(error) };
  }
  refresh(number);
  return {};
}

export async function addComment(number: number, formData: FormData) {
  const ctx = await getCurrentContext();
  await tickets.addComment(ctx, number, String(formData.get("body") ?? ""));
  refresh(number);
}

export async function attachMeeting(number: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    await tickets.setMeetingUrl(ctx, number, String(formData.get("url") ?? ""), String(formData.get("provider") ?? "Meeting"));
  } catch (error) {
    return { error: message(error) };
  }
  refresh(number);
  return {};
}

export async function startZoomMeeting(number: number, _prev: FormState): Promise<FormState> {
  const ctx = await getCurrentContext();
  try {
    const zoom = await getIntegration(ctx.workspace.id, "ZOOM");
    if (!zoom?.enabled) return { error: "Connect Zoom in Settings first." };
    const ticket = await tickets.findTicket(ctx, number);
    const url = await createZoomMeeting(zoom.config, `Triago #${ticket.number}: ${ticket.title}`);
    await tickets.setMeetingUrl(ctx, number, url, "Zoom");
  } catch (error) {
    return { error: message(error) };
  }
  refresh(number);
  return {};
}

export async function rerunTriage(number: number) {
  const ctx = await getCurrentContext();
  if (!(await getAnthropicKey(ctx.workspace.id))) return;
  const ticket = await tickets.findTicket(ctx, number);
  const { triageTicket } = await import("@/lib/ai/triage");
  after(() => triageTicket(ticket.id).catch((e) => console.error("[triago] AI triage failed:", e)));
}
