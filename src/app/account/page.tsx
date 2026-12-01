import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { roleLabel } from "@/lib/roles";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { changePassword, updateProfile } from "./actions";
import { logout } from "../auth-actions";

export const dynamic = "force-dynamic";

const input = "field w-full";
const card = "ios-card space-y-3 p-4 sm:p-5";

export default async function AccountPage() {
  const { user, workspace, role } = await getCurrentContext();
  const membership = await db.membership.findFirst({
    where: { userId: user.id, workspaceId: workspace.id },
    include: { department: true },
  });

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight sm:text-3xl">My account</h1>
      {user.mustChangePassword && (
        <p className="rounded-xl bg-amber-500/12 ring-1 ring-amber-500/25 p-3 text-sm">
          You&apos;re using a temporary password from your admin. Please choose your own below.
        </p>
      )}

      <section className={card}>
        <h2 className="font-semibold">Profile</h2>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
          <dt className="opacity-60">Email</dt><dd>{user.email}</dd>
          <dt className="opacity-60">Workspace</dt><dd>{workspace.name}</dd>
          <dt className="opacity-60">Role</dt><dd>{roleLabel[role]}</dd>
          {membership?.department && (<><dt className="opacity-60">Department</dt><dd>{membership.department.name}</dd></>)}
          {membership?.skills.length ? (<><dt className="opacity-60">Skills</dt><dd>{membership.skills.join(", ")}</dd></>) : null}
        </dl>
        <ActionForm action={updateProfile} className="flex gap-2">
          <input name="name" defaultValue={user.name} required className={input} aria-label="Your name" />
          <button className="btn btn-secondary">Save</button>
        </ActionForm>
      </section>

      <form action={logout} className="md:hidden">
        <button className="btn btn-danger w-full !py-2.5">Sign out</button>
      </form>

      <section className={card}>
        <h2 className="font-semibold">{user.passwordHash ? "Change password" : "Set a password"}</h2>
        <ActionForm action={changePassword} className="space-y-2">
          {user.passwordHash && (
            <input name="current" type="password" required autoComplete="current-password" placeholder="Current password" className={input} aria-label="Current password" />
          )}
          <input name="next" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" placeholder={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`} className={input} aria-label="New password" />
          <input name="confirm" type="password" required autoComplete="new-password" placeholder="Repeat new password" className={input} aria-label="Repeat new password" />
          <button className="btn btn-primary">Update password</button>
        </ActionForm>
      </section>
    </div>
  );
}
