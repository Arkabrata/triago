"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { getCurrentContext } from "@/lib/session";
import { addLeave as add, deleteLeave as remove } from "@/lib/team-service";

export type TeamState = { error?: string; ok?: string };

export async function addLeave(_prev: TeamState, fd: FormData): Promise<TeamState> {
  const ctx = await getCurrentContext();
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  try {
    await add(ctx, {
      userEmail: s("user") || undefined,
      type: (s("type") || "VACATION") as "VACATION",
      startDate: s("startDate"),
      endDate: s("endDate"),
      note: s("note"),
    });
  } catch (e) {
    return { error: e instanceof ZodError ? (e.issues[0]?.message ?? "Invalid input") : (e as Error).message };
  }
  revalidatePath("/team");
  return { ok: "Leave added." };
}

export async function deleteLeave(id: string) {
  const ctx = await getCurrentContext();
  await remove(ctx, id);
  revalidatePath("/team");
}
