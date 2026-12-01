import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Marks a notification read, then opens what it points to. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = (await auth())?.user?.id;
  if (!userId) redirect("/login");
  const n = await db.notification.findFirst({ where: { id: (await params).id, userId } });
  if (!n) redirect("/notifications");
  if (!n.readAt) await db.notification.update({ where: { id: n.id }, data: { readAt: new Date() } });
  // Stored paths are always internal; refuse anything that could leave the site.
  redirect(n.url.startsWith("/") && !n.url.startsWith("//") ? n.url : "/notifications");
}
