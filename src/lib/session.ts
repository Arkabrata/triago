import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "./db";
import type { ActorContext } from "./context";

/**
 * Returns the signed-in user and their workspace.
 * Redirects to /login when there is no valid session, so every page and
 * server action that calls this is protected.
 */
export async function getCurrentContext(): Promise<ActorContext> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const membership = await db.membership.findFirst({
    where: { userId, active: true },
    include: { user: true, workspace: true },
    orderBy: { workspace: { createdAt: "asc" } },
  });
  if (!membership) redirect("/login");

  return { user: membership.user, workspace: membership.workspace, role: membership.role };
}

/** Like getCurrentContext, but only for admins and team leads. */
export async function requireManager(): Promise<ActorContext> {
  const ctx = await getCurrentContext();
  if (ctx.role !== "ADMIN" && ctx.role !== "TEAM_LEAD") redirect("/tickets");
  return ctx;
}

/** Like getCurrentContext, but only for workspace admins. */
export async function requireAdmin(): Promise<ActorContext> {
  const ctx = await getCurrentContext();
  if (ctx.role !== "ADMIN") redirect("/tickets");
  return ctx;
}

/**
 * The signed-in user if their session is still valid in the database, else null.
 * A session can outlive its user (e.g. after the nightly demo reset), so pages
 * that redirect signed-in users away must check this rather than the cookie alone.
 */
export async function getSessionUser() {
  const userId = (await auth())?.user?.id;
  if (!userId) return null;
  return db.user.findFirst({ where: { id: userId, memberships: { some: { active: true } } } });
}
