"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentContext, requireAdmin } from "@/lib/session";
import { createApiToken } from "@/lib/api-tokens";
import { randomToken } from "@/lib/crypto";
import { getIntegration, saveIntegration } from "@/lib/integrations";
import { assertSafeUrl } from "@/lib/integrations/url-safety";
import { SLACK_HOSTS, sendSlack } from "@/lib/integrations/slack";
import { TEAMS_HOSTS, sendTeams } from "@/lib/integrations/teams";
import { sendWebhook } from "@/lib/integrations/webhook";
import type { TicketEvent } from "@/lib/events";
import { appUrl } from "@/lib/app-url";
import type { IntegrationType } from "@/generated/prisma/client";

export type SettingsState = { error?: string; ok?: string; token?: string };

const field = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export async function createToken(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await getCurrentContext();
  const token = await createApiToken(ctx, field(formData, "name"));
  revalidatePath("/settings");
  return { token };
}

export async function revokeToken(id: string) {
  const ctx = await getCurrentContext();
  await db.apiToken.deleteMany({ where: { id, userId: ctx.user.id } });
  revalidatePath("/settings");
}

export async function saveConnector(type: IntegrationType, _prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await requireAdmin();
  try {
    if (type === "SLACK") {
      await saveIntegration(ctx.workspace.id, "SLACK", { webhookUrl: assertSafeUrl(field(formData, "url"), SLACK_HOSTS) });
    } else if (type === "TEAMS") {
      await saveIntegration(ctx.workspace.id, "TEAMS", { webhookUrl: assertSafeUrl(field(formData, "url"), TEAMS_HOSTS) });
    } else if (type === "WEBHOOK") {
      const existing = await getIntegration(ctx.workspace.id, "WEBHOOK");
      await saveIntegration(ctx.workspace.id, "WEBHOOK", {
        url: assertSafeUrl(field(formData, "url")),
        secret: existing?.config.secret ?? `whsec_${randomToken(24)}`,
      });
    } else if (type === "ZOOM") {
      const accountId = field(formData, "accountId");
      const clientId = field(formData, "clientId");
      const clientSecret = field(formData, "clientSecret");
      if (!accountId || !clientId || !clientSecret) return { error: "All three Zoom fields are required." };
      await saveIntegration(ctx.workspace.id, "ZOOM", { accountId, clientId, clientSecret });
    }
  } catch (e) {
    return { error: errorText(e) };
  }
  revalidatePath("/settings");
  return { ok: "Saved." };
}

export async function removeConnector(type: IntegrationType) {
  const ctx = await requireAdmin();
  await db.integration.deleteMany({ where: { workspaceId: ctx.workspace.id, type } });
  revalidatePath("/settings");
}

export async function testConnector(type: IntegrationType, _prev: SettingsState): Promise<SettingsState> {
  const ctx = await requireAdmin();
  const event: TicketEvent = {
    type: "ticket.updated",
    workspaceId: ctx.workspace.id,
    actor: ctx.user.name,
    summary: "This is a test message from Triago. Your connector works!",
    ticket: { number: 0, title: "Test notification", status: "OPEN", priority: "LOW", url: appUrl("/tickets") },
  };
  try {
    if (type === "SLACK") {
      const i = await getIntegration(ctx.workspace.id, "SLACK");
      if (i) await sendSlack(i.config.webhookUrl, event);
    } else if (type === "TEAMS") {
      const i = await getIntegration(ctx.workspace.id, "TEAMS");
      if (i) await sendTeams(i.config.webhookUrl, event);
    } else if (type === "WEBHOOK") {
      const i = await getIntegration(ctx.workspace.id, "WEBHOOK");
      if (i) await sendWebhook(i.config.url, i.config.secret, event);
    }
  } catch (e) {
    return { error: `Test failed: ${errorText(e)}` };
  }
  return { ok: "Test message sent." };
}

export async function setAiTriage(formData: FormData) {
  const ctx = await requireAdmin();
  await db.workspace.update({
    where: { id: ctx.workspace.id },
    data: { aiTriageEnabled: formData.get("enabled") === "on" },
  });
  revalidatePath("/settings");
}
