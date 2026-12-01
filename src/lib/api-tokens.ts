import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import type { ActorContext } from "./context";

const PREFIX = "trg_";

/** Creates a token and returns the plain value. It is shown to the user once and never stored. */
export async function createApiToken(ctx: ActorContext, name: string) {
  const token = `${PREFIX}${randomToken(32)}`;
  await db.apiToken.create({
    data: {
      name: name.trim().slice(0, 80) || "API token",
      tokenHash: sha256(token),
      prefix: token.slice(0, 10),
      userId: ctx.user.id,
      workspaceId: ctx.workspace.id,
    },
  });
  return token;
}

/** Resolves a bearer token to the user and workspace it acts as. */
export async function authenticateApiToken(token: string | null | undefined): Promise<ActorContext | null> {
  if (!token?.startsWith(PREFIX)) return null;
  const row = await db.apiToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true, workspace: true },
  });
  if (!row) return null;

  const membership = await db.membership.findUnique({
    where: { userId_workspaceId: { userId: row.userId, workspaceId: row.workspaceId } },
  });
  if (!membership) return null; // user was removed from the workspace

  // Don't write on every request; once a minute is enough.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db.apiToken.update({ where: { id: row.id }, data: { lastUsedAt: new Date() } });
  }
  return { user: row.user, workspace: row.workspace, role: membership.role };
}

export function bearerToken(req: Request) {
  const header = req.headers.get("authorization");
  return header?.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : null;
}
