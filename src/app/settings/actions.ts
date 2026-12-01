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
import { DEMO_MODE, isSharedDemoWorkspace } from "@/lib/demo";
import Anthropic from "@anthropic-ai/sdk";

const DEMO_BLOCKED = "Connectors are turned off on the public demo. Self-host Triago to use them.";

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
  if (DEMO_MODE) return { error: DEMO_BLOCKED };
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
  if (DEMO_MODE) return { error: DEMO_BLOCKED };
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

/** Saves the workspace's own Anthropic API key after checking it works. */
export async function saveAnthropicKey(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await requireAdmin();
  if (isSharedDemoWorkspace(ctx.workspace)) {
    return { error: "The shared demo workspace can't hold API keys. Sign up to get your own workspace, then add your key there." };
  }
  const apiKey = field(formData, "apiKey");
  if (!apiKey.startsWith("sk-ant-")) return { error: "That doesn't look like an Anthropic API key (it should start with sk-ant-)." };

  try {
    // A cheap authenticated call to confirm the key is valid before saving it.
    await new Anthropic({ apiKey, maxRetries: 0, timeout: 10_000 }).models.list({ limit: 1 });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { error: "Anthropic rejected that key. Check it and try again." };
    if (e instanceof Anthropic.PermissionDeniedError) return { error: "That key doesn't have permission to use the API." };
    return { error: `Couldn't verify the key: ${errorText(e)}` };
  }

  await saveIntegration(ctx.workspace.id, "ANTHROPIC", { apiKey });
  revalidatePath("/settings");
  return { ok: "Key saved. New tickets will now be triaged by Claude." };
}

export async function removeAnthropicKey() {
  const ctx = await requireAdmin();
  await db.integration.deleteMany({ where: { workspaceId: ctx.workspace.id, type: "ANTHROPIC" } });
  revalidatePath("/settings");
}

export async function saveCategory(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const ctx = await requireAdmin();
  const id = field(formData, "id");
  const name = field(formData, "name").slice(0, 60);
  const slaHours = Number(field(formData, "slaHours"));
  if (!name) return { error: "Give the category a name." };
  if (!Number.isInteger(slaHours) || slaHours < 1 || slaHours > 24 * 90) {
    return { error: "SLA must be a whole number of hours between 1 and 2160." };
  }
  try {
    if (id) {
      await db.category.update({ where: { id, workspaceId: ctx.workspace.id }, data: { name, slaHours } });
    } else {
      await db.category.create({ data: { name, slaHours, workspaceId: ctx.workspace.id } });
    }
  } catch {
    return { error: `A category called "${name}" already exists.` };
  }
  revalidatePath("/settings");
  return { ok: id ? "Category updated. New tickets use the new SLA." : "Category added." };
}

export async function toggleCategory(id: string) {
  const ctx = await requireAdmin();
  const category = await db.category.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (category) await db.category.update({ where: { id }, data: { active: !category.active } });
  revalidatePath("/settings");
}
