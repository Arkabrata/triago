import { db } from "../db";
import { decryptJson, encryptJson } from "../crypto";
import type { TicketEvent } from "../events";
import type { IntegrationType } from "@/generated/prisma/client";
import { sendSlack } from "./slack";
import { sendTeams } from "./teams";
import { sendWebhook } from "./webhook";
import type { ZoomConfig } from "./zoom";

export type IntegrationConfigs = {
  SLACK: { webhookUrl: string };
  TEAMS: { webhookUrl: string };
  WEBHOOK: { url: string; secret: string };
  ZOOM: ZoomConfig;
  ANTHROPIC: { apiKey: string };
};

/**
 * The Anthropic key used for this workspace's AI triage: the workspace's own
 * key (added in Settings) first, then the server-wide ANTHROPIC_API_KEY.
 */
export async function getAnthropicKey(workspaceId: string): Promise<string | null> {
  const own = await getIntegration(workspaceId, "ANTHROPIC");
  if (own?.enabled && own.config.apiKey) return own.config.apiKey;
  return process.env.ANTHROPIC_API_KEY || null;
}

export async function getIntegration<T extends IntegrationType>(workspaceId: string, type: T) {
  const row = await db.integration.findUnique({ where: { workspaceId_type: { workspaceId, type } } });
  if (!row) return null;
  return { ...row, config: decryptJson<IntegrationConfigs[T]>(row.secretConfig) };
}

export async function saveIntegration<T extends IntegrationType>(
  workspaceId: string,
  type: T,
  config: IntegrationConfigs[T],
) {
  const secretConfig = encryptJson(config);
  await db.integration.upsert({
    where: { workspaceId_type: { workspaceId, type } },
    update: { secretConfig, enabled: true },
    create: { workspaceId, type, secretConfig },
  });
}

/** Sends an event to every enabled notification connector. Failures are logged, never thrown. */
export async function notify(event: TicketEvent) {
  const rows = await db.integration.findMany({
    where: { workspaceId: event.workspaceId, enabled: true, type: { in: ["SLACK", "TEAMS", "WEBHOOK"] } },
  });

  await Promise.all(
    rows.map(async (row) => {
      try {
        if (row.type === "SLACK") {
          await sendSlack(decryptJson<IntegrationConfigs["SLACK"]>(row.secretConfig).webhookUrl, event);
        } else if (row.type === "TEAMS") {
          await sendTeams(decryptJson<IntegrationConfigs["TEAMS"]>(row.secretConfig).webhookUrl, event);
        } else if (row.type === "WEBHOOK") {
          const cfg = decryptJson<IntegrationConfigs["WEBHOOK"]>(row.secretConfig);
          await sendWebhook(cfg.url, cfg.secret, event);
        }
      } catch (error) {
        console.error(`[triago] ${row.type} notification failed:`, error);
      }
    }),
  );
}
