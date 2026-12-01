import type { TicketEvent } from "../events";
import { postJson } from "./url-safety";

// Teams "Workflows" (Power Automate) webhook hosts. The older Office 365
// connector hosts are included for teams that still have them.
export const TEAMS_HOSTS = ["logic.azure.com", "powerplatform.com", "webhook.office.com"];

/** Posts an Adaptive Card to a Microsoft Teams Workflows webhook. */
export async function sendTeams(webhookUrl: string, event: TicketEvent) {
  const t = event.ticket;
  await postJson(
    webhookUrl,
    JSON.stringify({
      type: "message",
      attachments: [
        {
          contentType: "application/vnd.microsoft.card.adaptive",
          content: {
            $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
            type: "AdaptiveCard",
            version: "1.4",
            body: [
              { type: "TextBlock", text: `#${t.number} ${t.title}`, weight: "Bolder", size: "Medium", wrap: true },
              { type: "TextBlock", text: event.summary, wrap: true },
              {
                type: "FactSet",
                facts: [
                  { title: "Status", value: t.status },
                  { title: "Priority", value: t.priority },
                  { title: "By", value: event.actor },
                ],
              },
            ],
            actions: [{ type: "Action.OpenUrl", title: "Open ticket", url: t.url }],
          },
        },
      ],
    }),
  );
}
