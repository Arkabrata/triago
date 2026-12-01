import { db } from "./db";
import { appUrl } from "./app-url";
import { DEMO_MODE } from "./demo";

/**
 * Delivers a notification to people in a workspace: always in-app (the bell),
 * plus email (Resend API) and browser push (Web Push) when configured.
 * Never throws: delivery problems are logged so they can't break the action
 * that triggered them.
 */

export type NotificationInput = { title: string; body?: string; path: string };

export const emailConfigured = () => Boolean(process.env.EMAIL_API_KEY && process.env.EMAIL_FROM) && !DEMO_MODE;
export const pushConfigured = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

export async function notifyUsers(
  workspaceId: string,
  userIds: (string | null | undefined)[],
  input: NotificationInput,
  opts: { exclude?: string | null } = {},
) {
  try {
    const ids = [...new Set(userIds.filter((id): id is string => Boolean(id) && id !== opts.exclude))];
    if (ids.length === 0) return;
    // Only people who are still active in this workspace.
    const members = await db.membership.findMany({
      where: { workspaceId, active: true, userId: { in: ids } },
      include: { user: { select: { id: true, email: true, name: true, emailNotifications: true } } },
    });
    if (members.length === 0) return;
    const body = (input.body ?? "").slice(0, 500);
    await db.notification.createMany({
      data: members.map((m) => ({ userId: m.userId, workspaceId, title: input.title.slice(0, 200), body, url: input.path })),
    });
    await Promise.all([
      sendEmails(members.filter((m) => m.user.emailNotifications).map((m) => m.user), { ...input, body }),
      sendPush(members.map((m) => m.userId), { ...input, body }),
    ]);
  } catch (error) {
    console.error("[triago] notification failed:", error);
  }
}

/** Admins and team leads: who hears about new unassigned tickets. */
export async function managerIds(workspaceId: string) {
  const rows = await db.membership.findMany({
    where: { workspaceId, active: true, role: { in: ["ADMIN", "TEAM_LEAD"] } },
    select: { userId: true },
  });
  return rows.map((r) => r.userId);
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

async function sendEmails(users: { email: string; name: string }[], input: Required<NotificationInput>) {
  if (!emailConfigured() || users.length === 0) return;
  const url = appUrl(input.path);
  await Promise.all(
    users.map(async (u) => {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.EMAIL_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM,
            to: [u.email],
            subject: `Triago | ${input.title}`,
            text: `${input.title}\n\n${input.body}\n\nOpen: ${url}\n\nYou can turn off email notifications on your Notifications page.`,
            html: `<p><strong>${escapeHtml(input.title)}</strong></p><p>${escapeHtml(input.body)}</p><p><a href="${escapeHtml(url)}">Open in Triago</a></p><p style="color:#777;font-size:12px">You can turn off email notifications on your Notifications page.</p>`,
          }),
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) console.error(`[triago] email to ${u.email} failed: ${res.status}`);
      } catch (error) {
        console.error("[triago] email failed:", error);
      }
    }),
  );
}

async function sendPush(userIds: string[], input: Required<NotificationInput>) {
  if (!pushConfigured()) return;
  const subs = await db.pushSubscription.findMany({ where: { userId: { in: userIds } } });
  if (subs.length === 0) return;
  const webpush = await import("web-push");
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || appUrl(),
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  const payload = JSON.stringify({ title: input.title, body: input.body, url: input.path });
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 });
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // The browser unsubscribed or the subscription expired: forget it.
        if (status === 404 || status === 410) await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
        else console.error("[triago] push failed:", status ?? error);
      }
    }),
  );
}
