"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";

export async function markAllRead() {
  const { user, workspace } = await getCurrentContext();
  await db.notification.updateMany({ where: { userId: user.id, workspaceId: workspace.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
}

export async function setEmailNotifications(fd: FormData) {
  const { user } = await getCurrentContext();
  await db.user.update({ where: { id: user.id }, data: { emailNotifications: fd.get("enabled") === "on" } });
  revalidatePath("/notifications");
}

const subscription = z.object({
  endpoint: z.string().url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Saves this browser's push subscription for the signed-in user. */
export async function savePushSubscription(raw: unknown) {
  const { user } = await getCurrentContext();
  const sub = subscription.parse(raw);
  await db.pushSubscription.upsert({
    where: { endpoint: sub.endpoint },
    update: { userId: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    create: { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userId: user.id },
  });
  return { ok: true };
}

export async function removePushSubscription(endpoint: string) {
  const { user } = await getCurrentContext();
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: user.id } });
  return { ok: true };
}
