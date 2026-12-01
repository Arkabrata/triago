import type { TicketEvent } from "../events";
import { postJson } from "./url-safety";

export const SLACK_HOSTS = ["hooks.slack.com"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Posts to a Slack incoming webhook. */
export async function sendSlack(webhookUrl: string, event: TicketEvent) {
  const t = event.ticket;
  const text = `${event.summary} — #${t.number} ${t.title}`;
  await postJson(
    webhookUrl,
    JSON.stringify({
      text,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*<${t.url}|#${t.number} ${esc(t.title)}>*\n${esc(event.summary)}`,
          },
        },
        {
          type: "context",
          elements: [
            {
              type: "mrkdwn",
              text: `Status: *${t.status}* · Priority: *${t.priority}* · by ${esc(event.actor)}`,
            },
          ],
        },
      ],
    }),
  );
}
