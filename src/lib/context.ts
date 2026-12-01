import type { Role, User, Workspace } from "@/generated/prisma/client";

/** Who is acting, and in which workspace. Shared by the web UI, the MCP server and the API. */
export type ActorContext = {
  user: User;
  workspace: Workspace;
  role: Role;
};
