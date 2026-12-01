import { z } from "zod";
import { db } from "./db";
import type { ActorContext } from "./context";
import { canManage } from "./roles";

export class TeamError extends Error {}

export const LEAVE_TYPES = ["VACATION", "SICK", "PERSONAL", "OTHER"] as const;
export const leaveLabel: Record<(typeof LEAVE_TYPES)[number], string> = {
  VACATION: "Vacation",
  SICK: "Sick",
  PERSONAL: "Personal",
  OTHER: "Other",
};

/** Whole-day date at UTC midnight from "YYYY-MM-DD". */
export const dayUTC = (s: string) => new Date(`${s}T00:00:00.000Z`);
export const todayUTC = () => dayUTC(new Date().toISOString().slice(0, 10));

const leaveInput = z
  .object({
    userEmail: z.string().trim().toLowerCase().email().optional(),
    type: z.enum(LEAVE_TYPES).default("VACATION"),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a start date"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick an end date"),
    note: z.string().trim().max(200).default(""),
  })
  .refine((d) => d.endDate >= d.startDate, "Leave must end on or after its start date.")
  .refine((d) => (dayUTC(d.endDate).getTime() - dayUTC(d.startDate).getTime()) / 86_400_000 <= 90, "Leave can be at most 90 days.");

/** People log their own leave; admins and team leads can log it for anyone. */
export async function addLeave(ctx: ActorContext, raw: z.input<typeof leaveInput>) {
  const data = leaveInput.parse(raw);
  let userId = ctx.user.id;
  if (data.userEmail && data.userEmail !== ctx.user.email) {
    if (!canManage(ctx.role)) throw new TeamError("Only admins and team leads can add leave for someone else.");
    const member = await db.membership.findFirst({
      where: { workspaceId: ctx.workspace.id, active: true, user: { email: data.userEmail } },
    });
    if (!member) throw new TeamError(`${data.userEmail} isn't in this workspace.`);
    userId = member.userId;
  }
  const overlap = await db.leave.findFirst({
    where: {
      workspaceId: ctx.workspace.id,
      userId,
      startDate: { lte: dayUTC(data.endDate) },
      endDate: { gte: dayUTC(data.startDate) },
    },
  });
  if (overlap) throw new TeamError("This overlaps leave that's already booked.");
  return db.leave.create({
    data: {
      type: data.type,
      startDate: dayUTC(data.startDate),
      endDate: dayUTC(data.endDate),
      note: data.note,
      userId,
      createdById: ctx.user.id,
      workspaceId: ctx.workspace.id,
    },
  });
}

export async function deleteLeave(ctx: ActorContext, id: string) {
  const leave = await db.leave.findFirst({ where: { id, workspaceId: ctx.workspace.id } });
  if (!leave) return;
  if (leave.userId !== ctx.user.id && !canManage(ctx.role)) throw new TeamError("You can only cancel your own leave.");
  await db.leave.delete({ where: { id } });
}

/** People on leave today, so assignment pickers can flag them. */
export async function onLeaveToday(workspaceId: string) {
  const today = todayUTC();
  const rows = await db.leave.findMany({
    where: { workspaceId, startDate: { lte: today }, endDate: { gte: today } },
    select: { userId: true, endDate: true },
  });
  return new Map(rows.map((r) => [r.userId, r.endDate]));
}
