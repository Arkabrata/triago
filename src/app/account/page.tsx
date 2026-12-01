import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { roleLabel } from "@/lib/roles";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { changePassword, updateProfile } from "./actions";

export const dynamic = "force-dynamic";

const input = "w-full rounded-md border border-black/15 bg-transparent px-3 py-2 text-sm dark:border-white/20";
const card = "space-y-3 rounded-lg border border-black/10 p-4 dark:border-white/10";

export default async function AccountPage() {
  const { user, workspace, role } = await getCurrentContext();
  const membership = await db.membership.findFirst({
    where: { userId: user.id, workspaceId: workspace.id },
    include: { department: true },
  });

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">My account</h1>
      {user.mustChangePassword && (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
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
          <button className="rounded-md border border-black/15 px-3 text-sm dark:border-white/20">Save</button>
        </ActionForm>
      </section>

      <section className={card}>
        <h2 className="font-semibold">{user.passwordHash ? "Change password" : "Set a password"}</h2>
        <ActionForm action={changePassword} className="space-y-2">
          {user.passwordHash && (
            <input name="current" type="password" required autoComplete="current-password" placeholder="Current password" className={input} aria-label="Current password" />
          )}
          <input name="next" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" placeholder={`New password (at least ${MIN_PASSWORD_LENGTH} characters)`} className={input} aria-label="New password" />
          <input name="confirm" type="password" required autoComplete="new-password" placeholder="Repeat new password" className={input} aria-label="Repeat new password" />
          <button className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background">Update password</button>
        </ActionForm>
      </section>
    </div>
  );
}
