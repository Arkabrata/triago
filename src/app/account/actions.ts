"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/password";
import { DEMO_MODE } from "@/lib/demo";

export type AccountState = { error?: string; ok?: string };

const DEMO_ACCOUNTS = ["admin@triago.dev", "agent@triago.dev", "user@triago.dev"];

export async function changePassword(_prev: AccountState, fd: FormData): Promise<AccountState> {
  const { user } = await getCurrentContext();
  if (DEMO_MODE && DEMO_ACCOUNTS.includes(user.email)) {
    return { error: "The demo account's password can't be changed. Sign up to try this on your own account." };
  }
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  if (next.length < MIN_PASSWORD_LENGTH) return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "The new passwords don't match." };
  // Accounts that signed up with GitHub have no password yet and can set one directly.
  if (user.passwordHash && !(await bcrypt.compare(current, user.passwordHash))) {
    return { error: "Your current password is wrong." };
  }
  if (user.passwordHash && (await bcrypt.compare(next, user.passwordHash))) {
    return { error: "Choose a password different from your current one." };
  }
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next), mustChangePassword: false } });
  revalidatePath("/", "layout");
  return { ok: "Password changed." };
}

export async function updateProfile(_prev: AccountState, fd: FormData): Promise<AccountState> {
  const { user } = await getCurrentContext();
  const name = String(fd.get("name") ?? "").trim().slice(0, 100);
  if (!name) return { error: "Name is required." };
  await db.user.update({ where: { id: user.id }, data: { name } });
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}
