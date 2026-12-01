import { randomInt } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
import type { ActorContext } from "./context";
import { hashPassword } from "./password";
import { DEMO_MODE } from "./demo";
import { ROLES } from "./roles";
import type { Role } from "@/generated/prisma/client";

/** Workspace user and department administration. Admin-only. */

export class AdminError extends Error {}

function requireAdmin(ctx: ActorContext) {
  if (ctx.role !== "ADMIN") throw new AdminError("Only admins can manage users.");
}

/** The seeded demo logins can't be changed on the public demo, so nobody can lock others out. */
const DEMO_ACCOUNTS = ["admin@triago.dev", "agent@triago.dev", "user@triago.dev"];
function guardDemoAccount(email: string) {
  if (DEMO_MODE && DEMO_ACCOUNTS.includes(email.toLowerCase())) {
    throw new AdminError("The demo accounts can't be changed on the public demo. Try it on a user you added.");
  }
}

/** Readable temporary password, e.g. "maple-river-4821". Shown to the admin once. */
const WORDS = ["amber", "birch", "cedar", "delta", "ember", "fjord", "grove", "harbor", "island", "juniper", "kestrel", "lagoon", "maple", "nectar", "orbit", "prairie", "quartz", "river", "summit", "tundra", "umber", "valley", "willow", "zephyr"];
export function temporaryPassword() {
  const w = () => WORDS[randomInt(WORDS.length)];
  return `${w()}-${w()}-${randomInt(1000, 10000)}`;
}

const skillsList = z
  .union([z.array(z.string()), z.string()])
  .transform((v) => (Array.isArray(v) ? v : v.split(/[,;]/)).map((s) => s.trim()).filter(Boolean).slice(0, 20));

export const memberInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  role: z.enum(ROLES).default("REQUESTER"),
  department: z.string().trim().max(60).optional(),
  title: z.string().trim().max(80).optional(),
  employeeId: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  skills: skillsList.optional(),
});

async function departmentId(workspaceId: string, name: string | undefined) {
  if (!name) return null;
  const dept = await db.department.findFirst({ where: { workspaceId, name: { equals: name, mode: "insensitive" } } });
  if (!dept) throw new AdminError(`Unknown department "${name}". Create it first or fix the spelling.`);
  return dept.id;
}

export type MemberResult = { email: string; status: "created" | "added" | "updated"; tempPassword?: string };

/**
 * Adds someone to the workspace. New people get an account with a temporary
 * password; people who already have a Triago account just join the workspace
 * and keep their own password.
 */
export async function upsertMember(ctx: ActorContext, raw: z.input<typeof memberInput>, opts: { updateExisting?: boolean } = {}): Promise<MemberResult> {
  requireAdmin(ctx);
  const data = memberInput.parse(raw);
  const ws = ctx.workspace.id;
  const deptId = await departmentId(ws, data.department);
  const profile = {
    role: data.role as Role,
    departmentId: deptId,
    title: data.title || null,
    employeeId: data.employeeId || null,
    phone: data.phone || null,
    skills: data.skills ?? [],
  };

  const existing = await db.user.findUnique({ where: { email: data.email }, include: { memberships: true } });
  if (existing) {
    const membership = existing.memberships.find((m) => m.workspaceId === ws);
    if (membership) {
      if (!opts.updateExisting) throw new AdminError(`${data.email} is already in this workspace.`);
      guardDemoAccount(data.email);
      if (membership.role === "ADMIN" && profile.role !== "ADMIN") await assertAnotherAdmin(ws, membership.id);
      await db.membership.update({ where: { id: membership.id }, data: profile });
      return { email: data.email, status: "updated" };
    }
    await db.membership.create({ data: { ...profile, userId: existing.id, workspaceId: ws } });
    return { email: data.email, status: "added" };
  }

  const tempPassword = temporaryPassword();
  await db.user.create({
    data: {
      name: data.name,
      email: data.email,
      passwordHash: await hashPassword(tempPassword),
      mustChangePassword: true,
      memberships: { create: { ...profile, workspaceId: ws } },
    },
  });
  return { email: data.email, status: "created", tempPassword };
}

async function getMembership(ctx: ActorContext, membershipId: string) {
  const m = await db.membership.findFirst({ where: { id: membershipId, workspaceId: ctx.workspace.id }, include: { user: true } });
  if (!m) throw new AdminError("User not found.");
  return m;
}

/** A workspace must always keep at least one active admin. */
async function assertAnotherAdmin(workspaceId: string, exceptMembershipId: string) {
  const others = await db.membership.count({
    where: { workspaceId, role: "ADMIN", active: true, id: { not: exceptMembershipId } },
  });
  if (others === 0) throw new AdminError("A workspace needs at least one active admin.");
}

export async function updateMember(
  ctx: ActorContext,
  membershipId: string,
  raw: Partial<Omit<z.input<typeof memberInput>, "email">> & { active?: boolean },
) {
  requireAdmin(ctx);
  const m = await getMembership(ctx, membershipId);
  const data = memberInput.omit({ email: true }).partial().parse(raw);
  const roleChange = data.role && data.role !== m.role;
  const deactivate = raw.active === false && m.active;
  if (roleChange || deactivate) guardDemoAccount(m.user.email);
  if (deactivate && m.userId === ctx.user.id) throw new AdminError("You can't deactivate yourself.");
  if (m.role === "ADMIN" && ((roleChange && data.role !== "ADMIN") || deactivate)) await assertAnotherAdmin(ctx.workspace.id, m.id);

  await db.$transaction([
    db.membership.update({
      where: { id: m.id },
      data: {
        ...(data.role ? { role: data.role } : {}),
        ...(data.department !== undefined ? { departmentId: await departmentId(ctx.workspace.id, data.department) } : {}),
        ...(data.title !== undefined ? { title: data.title || null } : {}),
        ...(data.employeeId !== undefined ? { employeeId: data.employeeId || null } : {}),
        ...(data.phone !== undefined ? { phone: data.phone || null } : {}),
        ...(data.skills !== undefined ? { skills: data.skills } : {}),
        ...(raw.active !== undefined ? { active: raw.active } : {}),
      },
    }),
    ...(data.name ? [db.user.update({ where: { id: m.userId }, data: { name: data.name } })] : []),
  ]);
}

/**
 * Sets a new temporary password. Only allowed when the person belongs to this
 * workspace alone, so an admin here can never take over an account that is
 * also used in someone else's workspace.
 */
export async function resetPassword(ctx: ActorContext, membershipId: string) {
  requireAdmin(ctx);
  const m = await getMembership(ctx, membershipId);
  guardDemoAccount(m.user.email);
  const elsewhere = await db.membership.count({ where: { userId: m.userId, workspaceId: { not: ctx.workspace.id } } });
  if (elsewhere > 0) {
    throw new AdminError(`${m.user.email} also uses Triago in another workspace, so only they can change their password.`);
  }
  const tempPassword = temporaryPassword();
  await db.user.update({
    where: { id: m.userId },
    data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true },
  });
  return tempPassword;
}

export async function saveDepartment(ctx: ActorContext, id: string | null, name: string) {
  requireAdmin(ctx);
  const clean = z.string().trim().min(1, "Name the department").max(60).parse(name);
  try {
    if (id) await db.department.update({ where: { id, workspaceId: ctx.workspace.id }, data: { name: clean } });
    else await db.department.create({ data: { name: clean, workspaceId: ctx.workspace.id } });
  } catch {
    throw new AdminError(`A department called "${clean}" already exists.`);
  }
}

export async function deleteDepartment(ctx: ActorContext, id: string) {
  requireAdmin(ctx);
  // Members of a deleted department simply have no department (onDelete: SetNull).
  await db.department.deleteMany({ where: { id, workspaceId: ctx.workspace.id } });
}

// ---------------------------------------------------------------- bulk import

export const BULK_COLUMNS = ["name", "email", "role", "department", "title", "employee_id", "phone", "skills"] as const;
export const BULK_MAX_ROWS = 500;

/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

const ROLE_ALIASES: Record<string, Role> = {
  admin: "ADMIN",
  "team lead": "TEAM_LEAD",
  team_lead: "TEAM_LEAD",
  lead: "TEAM_LEAD",
  "team member": "AGENT",
  agent: "AGENT",
  member: "AGENT",
  employee: "REQUESTER",
  requester: "REQUESTER",
};

export type BulkResult = {
  created: number;
  added: number;
  updated: number;
  errors: { row: number; message: string }[];
  passwords: { email: string; tempPassword: string }[];
};

/** Imports people from CSV or XLSX rows. Each row is handled on its own, so one bad row doesn't stop the rest. */
export async function importMembers(ctx: ActorContext, table: unknown[][]): Promise<BulkResult> {
  requireAdmin(ctx);
  const result: BulkResult = { created: 0, added: 0, updated: 0, errors: [], passwords: [] };
  if (table.length < 2) throw new AdminError("The file has no rows under the header.");
  const header = table[0].map((h) => String(h ?? "").trim().toLowerCase().replace(/\s+/g, "_"));
  for (const required of ["name", "email"]) {
    if (!header.includes(required)) throw new AdminError(`Missing the "${required}" column. Download the template to see the format.`);
  }
  const body = table.slice(1);
  if (body.length > BULK_MAX_ROWS) throw new AdminError(`Import at most ${BULK_MAX_ROWS} people at a time.`);

  for (const [i, cells] of body.entries()) {
    const rowNumber = i + 2; // spreadsheet row, counting the header
    const get = (col: string) => {
      const idx = header.indexOf(col);
      const v = idx === -1 ? undefined : cells[idx];
      return v === null || v === undefined ? undefined : String(v).trim() || undefined;
    };
    try {
      const roleRaw = get("role");
      const role = roleRaw ? ROLE_ALIASES[roleRaw.toLowerCase()] ?? (ROLES as readonly string[]).find((r) => r === roleRaw.toUpperCase()) : "REQUESTER";
      if (!role) throw new AdminError(`Unknown role "${roleRaw}". Use Admin, Team lead, Team member or Employee.`);
      const res = await upsertMember(
        ctx,
        {
          name: get("name") ?? "",
          email: get("email") ?? "",
          role: role as Role,
          department: get("department"),
          title: get("title"),
          employeeId: get("employee_id"),
          phone: get("phone"),
          skills: get("skills"),
        },
        { updateExisting: true },
      );
      result[res.status]++;
      if (res.tempPassword) result.passwords.push({ email: res.email, tempPassword: res.tempPassword });
    } catch (e) {
      const message = e instanceof z.ZodError ? e.issues[0]?.message ?? "Invalid row" : e instanceof Error ? e.message : "Invalid row";
      result.errors.push({ row: rowNumber, message });
    }
  }
  return result;
}
