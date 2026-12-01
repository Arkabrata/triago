import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "./db";

/**
 * Returns the signed-in user and their workspace.
 * Redirects to /login when there is no valid session, so every page and
 * server action that calls this is protected.
 */
export async function getCurrentContext() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const membership = await db.membership.findFirst({
    where: { userId },
    include: { user: true, workspace: true },
    orderBy: { workspace: { createdAt: "asc" } },
  });
  if (!membership) redirect("/login");

  return { user: membership.user, workspace: membership.workspace, role: membership.role };
}
