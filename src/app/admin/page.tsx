import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { ROLES, roleDescription, roleLabel } from "@/lib/roles";
import { BULK_COLUMNS, BULK_MAX_ROWS } from "@/lib/admin-service";
import type { Prisma } from "@/generated/prisma/client";
import {
  addMember,
  bulkImport,
  deleteDepartment,
  editMember,
  resetMemberPassword,
  saveDepartment,
  setMemberActive,
} from "./actions";
import { AdminButton, AdminForm, BulkImportForm } from "./forms";

export const dynamic = "force-dynamic";

const input = "w-full rounded-md border border-black/15 bg-transparent px-2 py-1.5 text-sm dark:border-white/20";
const card = "space-y-3 rounded-lg border border-black/10 p-4 dark:border-white/10";
const primary = "rounded-md bg-foreground px-3 py-1.5 text-sm text-background";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; show?: string }> }) {
  const ctx = await requireAdmin();
  const { tab = "users", q = "", show } = await searchParams;
  const ws = ctx.workspace.id;
  const query = q.trim().slice(0, 100);

  const tabs = [
    ["users", "Users"],
    ["departments", "Departments"],
    ["import", "Bulk upload"],
  ] as const;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="text-sm opacity-70">{ctx.workspace.name}</p>
      </header>
      <nav className="flex gap-2 text-sm">
        {tabs.map(([id, label]) => (
          <Link
            key={id}
            href={`/admin?tab=${id}`}
            className={`rounded-full border px-3 py-1 ${tab === id ? "border-foreground bg-foreground text-background" : "border-black/15 dark:border-white/20"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {tab === "users" && <Users ws={ws} query={query} showInactive={show === "inactive"} selfId={ctx.user.id} />}
      {tab === "departments" && <Departments ws={ws} />}
      {tab === "import" && <Import />}
    </div>
  );
}

async function Users({ ws, query, showInactive, selfId }: { ws: string; query: string; showInactive: boolean; selfId: string }) {
  const roleMatch = ROLES.find((r) => roleLabel[r].toLowerCase() === query.toLowerCase());
  const where: Prisma.MembershipWhereInput = {
    workspaceId: ws,
    active: !showInactive,
    ...(query
      ? {
          OR: [
            { user: { name: { contains: query, mode: "insensitive" } } },
            { user: { email: { contains: query, mode: "insensitive" } } },
            { employeeId: { contains: query, mode: "insensitive" } },
            { phone: { contains: query } },
            { title: { contains: query, mode: "insensitive" } },
            { department: { name: { contains: query, mode: "insensitive" } } },
            ...(roleMatch ? [{ role: roleMatch }] : []),
          ],
        }
      : {}),
  };
  const [members, departments] = await Promise.all([
    db.membership.findMany({ where, include: { user: true, department: true }, orderBy: { user: { name: "asc" } } }),
    db.department.findMany({ where: { workspaceId: ws }, orderBy: { name: "asc" } }),
  ]);
  const deptOptions = (
    <>
      <option value="">No department</option>
      {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
    </>
  );

  return (
    <div className="space-y-6">
      <form className="flex flex-wrap gap-2" action="/admin">
        <input type="hidden" name="tab" value="users" />
        {showInactive && <input type="hidden" name="show" value="inactive" />}
        <input name="q" defaultValue={query} placeholder="Search name, email, employee ID, phone, department or role" className={`${input} min-w-64 flex-1`} aria-label="Search users" />
        <button className={primary}>Search</button>
        <Link href={showInactive ? "/admin?tab=users" : "/admin?tab=users&show=inactive"} className="self-center text-sm underline opacity-70">
          {showInactive ? "Show active users" : "Show deactivated users"}
        </Link>
      </form>

      <p className="text-sm opacity-70">{members.length} {showInactive ? "deactivated" : "active"} {members.length === 1 ? "person" : "people"}</p>

      <ul className="space-y-2">
        {members.map((m) => (
          <li key={m.id} className={card}>
            <details>
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-medium">{m.user.name}</span>
                <span className="text-sm opacity-70">{m.user.email}</span>
                <span className="rounded bg-indigo-500/10 px-1.5 text-xs text-indigo-700 dark:text-indigo-300">{roleLabel[m.role]}</span>
                {m.department && <span className="text-xs opacity-70">{m.department.name}</span>}
                {m.employeeId && <span className="font-mono text-xs opacity-60">{m.employeeId}</span>}
                {m.user.mustChangePassword && <span className="text-xs text-amber-700 dark:text-amber-400">temporary password</span>}
              </summary>
              <div className="mt-3 space-y-3">
                <AdminForm action={editMember.bind(null, m.id)} className="grid gap-2 sm:grid-cols-2">
                  <label className="text-xs opacity-80">Name<input name="name" defaultValue={m.user.name} required className={input} /></label>
                  <label className="text-xs opacity-80">Role
                    <select name="role" defaultValue={m.role} className={input}>
                      {ROLES.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
                    </select>
                  </label>
                  <label className="text-xs opacity-80">Department<select name="department" defaultValue={m.department?.name ?? ""} className={input}>{deptOptions}</select></label>
                  <label className="text-xs opacity-80">Job title<input name="title" defaultValue={m.title ?? ""} className={input} /></label>
                  <label className="text-xs opacity-80">Employee ID<input name="employeeId" defaultValue={m.employeeId ?? ""} className={input} /></label>
                  <label className="text-xs opacity-80">Phone<input name="phone" defaultValue={m.phone ?? ""} className={input} /></label>
                  <label className="text-xs opacity-80 sm:col-span-2">Skills (comma separated)<input name="skills" defaultValue={m.skills.join(", ")} className={input} /></label>
                  <div className="sm:col-span-2"><button className={primary}>Save</button></div>
                </AdminForm>
                {m.userId !== selfId && (
                  <div className="flex flex-wrap gap-4">
                    <AdminButton
                      action={resetMemberPassword.bind(null, m.id, m.user.email)}
                      label="Reset password"
                      confirm={`Give ${m.user.name} a new temporary password? Their current password stops working.`}
                    />
                    <AdminButton
                      action={setMemberActive.bind(null, m.id, !m.active)}
                      label={m.active ? "Deactivate" : "Reactivate"}
                      danger={m.active}
                      confirm={m.active ? `Deactivate ${m.user.name}? They won't be able to sign in to this workspace.` : undefined}
                    />
                  </div>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>

      <section className={card}>
        <h2 className="font-semibold">Add a person</h2>
        <AdminForm action={addMember} className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs opacity-80">Name<input name="name" required className={input} /></label>
          <label className="text-xs opacity-80">Email<input name="email" type="email" required className={input} /></label>
          <label className="text-xs opacity-80">Role
            <select name="role" defaultValue="REQUESTER" className={input}>
              {ROLES.map((r) => <option key={r} value={r}>{roleLabel[r]}: {roleDescription[r]}</option>)}
            </select>
          </label>
          <label className="text-xs opacity-80">Department<select name="department" defaultValue="" className={input}>{deptOptions}</select></label>
          <label className="text-xs opacity-80">Job title<input name="title" className={input} /></label>
          <label className="text-xs opacity-80">Employee ID<input name="employeeId" className={input} /></label>
          <label className="text-xs opacity-80">Phone<input name="phone" className={input} /></label>
          <label className="text-xs opacity-80">Skills<input name="skills" placeholder="Networking, Laptops" className={input} /></label>
          <div className="sm:col-span-2">
            <button className={primary}>Add person</button>
            <p className="mt-1 text-xs opacity-60">New people get a temporary password to share with them. People who already use Triago keep their own.</p>
          </div>
        </AdminForm>
      </section>
    </div>
  );
}

async function Departments({ ws }: { ws: string }) {
  const departments = await db.department.findMany({
    where: { workspaceId: ws },
    include: { _count: { select: { members: true } } },
    orderBy: { name: "asc" },
  });
  return (
    <div className={`${card} max-w-xl`}>
      <p className="text-sm opacity-70">Departments group people for reports and bulk upload.</p>
      {departments.map((d) => (
        <div key={d.id} className="flex items-start gap-2">
          <div className="flex-1">
            <AdminForm action={saveDepartment} className="flex gap-2">
              <input type="hidden" name="id" value={d.id} />
              <input name="name" defaultValue={d.name} required className={input} aria-label="Department name" />
              <button className="rounded-md border border-black/15 px-3 text-sm dark:border-white/20">Rename</button>
            </AdminForm>
          </div>
          <span className="pt-2 text-xs opacity-60">{d._count.members} people</span>
          <form action={deleteDepartment.bind(null, d.id)} className="pt-1.5">
            <button className="text-sm text-red-600" aria-label={`Delete ${d.name}`}>Delete</button>
          </form>
        </div>
      ))}
      <AdminForm action={saveDepartment} className="flex gap-2">
        <input name="name" required placeholder="New department" className={input} aria-label="New department" />
        <button className={primary}>Add</button>
      </AdminForm>
    </div>
  );
}

function Import() {
  return (
    <div className={`${card} max-w-2xl`}>
      <h2 className="font-semibold">Bulk upload people</h2>
      <ol className="list-decimal space-y-1 pl-5 text-sm opacity-80">
        <li>
          Download the template:{" "}
          <a href="/api/admin/template?format=xlsx" className="underline">Excel</a> or{" "}
          <a href="/api/admin/template?format=csv" className="underline">CSV</a>. The Excel file includes an Options sheet with valid roles and departments.
        </li>
        <li>One person per row. Columns: <code>{BULK_COLUMNS.join(", ")}</code>. Only name and email are required.</li>
        <li>Upload it below (up to {BULK_MAX_ROWS} rows). Existing people are updated; new people get temporary passwords.</li>
      </ol>
      <BulkImportForm action={bulkImport} />
    </div>
  );
}
