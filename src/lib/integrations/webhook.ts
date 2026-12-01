import { hmacSha256 } from "../crypto";
import type { TicketEvent } from "../events";
import { postJson } from "./url-safety";

/**
 * Sends a signed JSON event. Receivers verify it by computing
 * HMAC-SHA256(secret, rawBody) and comparing it with X-Triago-Signature.
 */
export async function sendWebhook(url: string, secret: string, event: TicketEvent) {
  const body = JSON.stringify({ event: event.type, sentAt: new Date().toISOString(), data: event });
  await postJson(url, body, {
    "X-Triago-Event": event.type,
    "X-Triago-Signature": `sha256=${hmacSha256(secret, body)}`,
  });
}
