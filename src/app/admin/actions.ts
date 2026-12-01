"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import readXlsxFile from "read-excel-file/node";
import { requireAdmin } from "@/lib/session";
import * as admin from "@/lib/admin-service";
import type { Role } from "@/generated/prisma/client";

export type AdminState = {
  error?: string;
  ok?: string;
  tempPassword?: { email: string; password: string };
  bulk?: admin.BulkResult;
};

const msg = (e: unknown) =>
  e instanceof ZodError ? (e.issues[0]?.message ?? "Invalid input") : e instanceof Error ? e.message : "Something went wrong";
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function addMember(_prev: AdminState, fd: FormData): Promise<AdminState> {
  const ctx = await requireAdmin();
  try {
    const res = await admin.upsertMember(ctx, {
      name: str(fd, "name"),
      email: str(fd, "email"),
      role: str(fd, "role") as Role,
      department: str(fd, "department") || undefined,
      title: str(fd, "title") || undefined,
      employeeId: str(fd, "employeeId") || undefined,
      phone: str(fd, "phone") || undefined,
      skills: str(fd, "skills"),
    });
    revalidatePath("/admin");
    if (res.tempPassword) return { ok: "Account created.", tempPassword: { email: res.email, password: res.tempPassword } };
    return { ok: `${res.email} already had a Triago account and was added to this workspace with their existing password.` };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function editMember(membershipId: string, _prev: AdminState, fd: FormData): Promise<AdminState> {
  const ctx = await requireAdmin();
  try {
    await admin.updateMember(ctx, membershipId, {
      name: str(fd, "name"),
      role: str(fd, "role") as Role,
      department: str(fd, "department"),
      title: str(fd, "title"),
      employeeId: str(fd, "employeeId"),
      phone: str(fd, "phone"),
      skills: str(fd, "skills"),
    });
  } catch (e) {
    return { error: msg(e) };
  }
  revalidatePath("/admin");
  return { ok: "Saved." };
}

export async function setMemberActive(membershipId: string, active: boolean, _prev: AdminState): Promise<AdminState> {
  const ctx = await requireAdmin();
  try {
    await admin.updateMember(ctx, membershipId, { active });
  } catch (e) {
    return { error: msg(e) };
  }
  revalidatePath("/admin");
  return { ok: active ? "Reactivated." : "Deactivated. They can no longer sign in to this workspace." };
}

export async function resetMemberPassword(membershipId: string, email: string, _prev: AdminState): Promise<AdminState> {
  const ctx = await requireAdmin();
  try {
    const password = await admin.resetPassword(ctx, membershipId);
    return { ok: "Password reset.", tempPassword: { email, password } };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function saveDepartment(_prev: AdminState, fd: FormData): Promise<AdminState> {
  const ctx = await requireAdmin();
  try {
    await admin.saveDepartment(ctx, str(fd, "id") || null, str(fd, "name"));
  } catch (e) {
    return { error: msg(e) };
  }
  revalidatePath("/admin");
  return { ok: "Saved." };
}

export async function deleteDepartment(id: string) {
  const ctx = await requireAdmin();
  await admin.deleteDepartment(ctx, id);
  revalidatePath("/admin");
}

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export async function bulkImport(_prev: AdminState, fd: FormData): Promise<AdminState> {
  const ctx = await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV or Excel file." };
  if (file.size > MAX_IMPORT_BYTES) return { error: "The file must be 2 MB or smaller." };
  try {
    const name = file.name.toLowerCase();
    let table: unknown[][];
    if (name.endsWith(".csv")) {
      table = admin.parseCsv(await file.text());
    } else if (name.endsWith(".xlsx")) {
      const sheets = await readXlsxFile(Buffer.from(await file.arrayBuffer()));
      // Use the "People" sheet from our template, otherwise the first sheet.
      table = (sheets.find((s) => s.sheet.toLowerCase() === "people") ?? sheets[0])?.data ?? [];
    } else {
      return { error: "Upload a .csv or .xlsx file." };
    }
    const bulk = await admin.importMembers(ctx, table);
    revalidatePath("/admin");
    return { bulk };
  } catch (e) {
    return { error: msg(e) };
  }
}
