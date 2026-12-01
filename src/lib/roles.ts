import type { Role } from "@/generated/prisma/client";

export const ROLES = ["ADMIN", "TEAM_LEAD", "AGENT", "REQUESTER"] as const satisfies readonly Role[];

export const roleLabel: Record<Role, string> = {
  ADMIN: "Admin",
  TEAM_LEAD: "Team lead",
  AGENT: "Team member",
  REQUESTER: "Employee",
};

export const roleDescription: Record<Role, string> = {
  ADMIN: "Everything, including users, connectors and settings",
  TEAM_LEAD: "Assigns work, sets committed dates, manages team leave",
  AGENT: "Works tickets and tasks",
  REQUESTER: "Raises tickets and follows their own requests",
};

/** Admins and team leads run the team. */
export const canManage = (role: Role) => role === "ADMIN" || role === "TEAM_LEAD";
/** Everyone except requesters works tickets and tasks. */
export const isStaff = (role: Role) => role !== "REQUESTER";
