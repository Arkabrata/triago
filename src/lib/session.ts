import { db } from "./db";

/**
 * Temporary stand-in for authentication: returns the seeded demo admin
 * and workspace. Replace with real auth (e.g. Auth.js) in the next milestone.
 */
export async function getCurrentContext() {
  const membership = await db.membership.findFirst({
    where: { workspace: { slug: "demo" }, role: "ADMIN" },
    include: { user: true, workspace: true },
  });
  if (!membership) {
    throw new Error("Demo workspace not found. Run `npm run db:seed`.");
  }
  return { user: membership.user, workspace: membership.workspace, role: membership.role };
}
