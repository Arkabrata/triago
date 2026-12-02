import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { canManage, roleLabel } from "@/lib/roles";
import { LEAVE_TYPES, leaveLabel, todayUTC } from "@/lib/team-service";
import { addLeave, deleteLeave } from "./actions";

export const dynamic = "force-dynamic";

const input = "field";
const card = "ios-card space-y-3 p-4 sm:p-5";
const DAY = 86_400_000;
const leaveColor: Record<string, string> = {
  VACATION: "bg-sky-500/70",
  SICK: "bg-rose-500/70",
  PERSONAL: "bg-violet-500/70",
  OTHER: "bg-slate-500/70",
};

/** The month to show ("2026-12"), defaulting to the current one. */
function monthRange(param: string | undefined) {
  const today = todayUTC();
  const [y, m] = /^\d{4}-\d{2}$/.test(param ?? "")
    ? param!.split("-").map(Number)
    : [today.getUTCFullYear(), today.getUTCMonth() + 1];
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 0));
  const shift = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
  return { start, end, today, label: start.toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" }), prev: shift(-1), next: shift(1) };
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const ctx = await getCurrentContext();
  if (ctx.role === "REQUESTER") redirect("/tickets");
  const manager = canManage(ctx.role);
  const ws = ctx.workspace.id;
  const { month } = await searchParams;
  const { start, end, today, label, prev, next } = monthRange(month);
  const days = Array.from({ length: end.getUTCDate() }, (_, i) => new Date(start.getTime() + i * DAY));

  const [members, leaves, openTickets, tasks] = await Promise.all([
    db.membership.findMany({
      where: { workspaceId: ws, active: true, role: { not: "REQUESTER" } },
      include: { user: true, department: true },
      orderBy: { user: { name: "asc" } },
    }),
    db.leave.findMany({
      where: { workspaceId: ws, endDate: { gte: start < today ? start : today } },
      include: { user: true },
      orderBy: { startDate: "asc" },
    }),
    db.ticket.findMany({
      where: { workspaceId: ws, status: { notIn: ["RESOLVED", "CLOSED"] } },
      select: { slaDueAt: true, assignees: { select: { id: true } } },
    }),
    db.task.findMany({
      where: { project: { workspaceId: ws }, status: { not: "DONE" } },
      select: { dueDate: true, storyPoints: true, assignees: { select: { id: true } } },
    }),
  ]);

  const onLeave = (userId: string, d: Date) => leaves.find((l) => l.userId === userId && l.startDate <= d && l.endDate >= d);
  const sameDay = (a: Date | null, d: Date) => Boolean(a && a.toISOString().slice(0, 10) === d.toISOString().slice(0, 10));
  const load = members.map((m) => {
    const myTickets = openTickets.filter((t) => t.assignees.some((a) => a.id === m.userId));
    const myTasks = tasks.filter((t) => t.assignees.some((a) => a.id === m.userId));
    return {
      m,
      tickets: myTickets.length,
      tasks: myTasks.length,
      points: myTasks.reduce((n, t) => n + (t.storyPoints ?? 0), 0),
      dueOn: (d: Date) => myTickets.filter((t) => sameDay(t.slaDueAt, d)).length + myTasks.filter((t) => sameDay(t.dueDate, d)).length,
      awayToday: onLeave(m.userId, today),
    };
  });
  const upcoming = leaves.filter((l) => l.endDate >= today);

  return (
    <div className="space-y-8">
      <h1 className="text-[28px] font-bold tracking-tight sm:text-3xl">Team</h1>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Roster &amp; workload</h2>
        {/* Phones: one card per person instead of a wide table. */}
        <ul className="ios-card ios-list overflow-hidden md:hidden">
          {load.map(({ m, tickets, tasks, points, awayToday }) => (
            <li key={m.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{m.user.name}</p>
                  <p className="truncate text-xs text-muted">
                    {[roleLabel[m.role], m.title, m.department?.name].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {awayToday && (
                  <span className="shrink-0 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs text-sky-700 dark:text-sky-300">
                    on leave until {awayToday.endDate.toISOString().slice(5, 10)}
                  </span>
                )}
              </div>
              {m.skills.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {m.skills.map((s) => (
                    <span key={s} className="rounded-full bg-accent/10 px-2 text-xs text-accent">{s}</span>
                  ))}
                </div>
              )}
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["Tickets", tickets],
                  ["Tasks", tasks],
                  ["Points", points],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-surface-2 py-1.5">
                    <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                    <dt className="text-[11px] text-muted">{label}</dt>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
        <div className="ios-card hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-black/[0.03] dark:bg-white/[0.04]">
              <tr>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Skills</th>
                <th className="px-3 py-2 text-right font-medium">Open tickets</th>
                <th className="px-3 py-2 text-right font-medium">Open tasks</th>
                <th className="px-3 py-2 text-right font-medium">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-separator">
              {load.map(({ m, tickets, tasks, points, awayToday }) => (
                <tr key={m.id}>
                  <td className="px-3 py-2">
                    {m.user.name}
                    {awayToday && (
                      <span className="ml-2 rounded bg-sky-500/15 px-1.5 text-xs text-sky-700 dark:text-sky-300">
                        on leave until {awayToday.endDate.toISOString().slice(5, 10)}
                      </span>
                    )}
                    <div className="text-xs opacity-60">{[m.title, m.department?.name].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="px-3 py-2">{roleLabel[m.role]}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {m.skills.map((s) => (
                        <span key={s} className="rounded-full bg-accent/10 px-2 text-xs text-accent">{s}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{tickets}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{tasks}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs opacity-60">
          Skills and job titles are set by admins in Admin → Users. People on leave are flagged when you assign tickets and tasks.
        </p>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Calendar · {label}</h2>
          <div className="flex gap-3 text-sm">
            <Link href={`/team?month=${prev}`} className="underline">← Previous</Link>
            <Link href="/team" className="underline">This month</Link>
            <Link href={`/team?month=${next}`} className="underline">Next →</Link>
          </div>
        </div>
        <div className="ios-card overflow-x-auto">
          <table className="text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-background px-2 py-1 text-left font-medium">Person</th>
                {days.map((d) => (
                  <th
                    key={d.toISOString()}
                    className={`w-7 px-0.5 py-1 text-center font-normal ${[0, 6].includes(d.getUTCDay()) ? "opacity-40" : ""} ${sameDay(d, today) ? "text-indigo-600 font-bold" : ""}`}
                  >
                    {d.getUTCDate()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {load.map(({ m, dueOn }) => (
                <tr key={m.id} className="border-t border-separator">
                  <td className="sticky left-0 whitespace-nowrap bg-background px-2 py-1">{m.user.name.split(" ")[0]}</td>
                  {days.map((d) => {
                    const leave = onLeave(m.userId, d);
                    const due = dueOn(d);
                    return (
                      <td
                        key={d.toISOString()}
                        title={leave ? `${leaveLabel[leave.type]} leave${leave.note ? `: ${leave.note}` : ""}` : due ? `${due} due` : undefined}
                        className={`h-7 text-center ${leave ? `${leaveColor[leave.type]} text-white` : [0, 6].includes(d.getUTCDay()) ? "bg-black/[0.03] dark:bg-white/[0.03]" : ""}`}
                      >
                        {leave ? leaveLabel[leave.type][0] : due ? <span className={due > 2 ? "font-bold text-red-600" : ""}>{due}</span> : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs opacity-60">
          Coloured cells are leave (V vacation, S sick, P personal, O other). Numbers are tickets due (SLA) and tasks due that day; red
          means more than two.
        </p>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className={card}>
          <h2 className="font-semibold">Book leave</h2>
          <ActionForm action={addLeave} className="space-y-2">
            {manager && (
              <select name="user" defaultValue={ctx.user.email} className={`w-full ${input}`} aria-label="Person">
                {members.map((m) => <option key={m.id} value={m.user.email}>{m.user.name}</option>)}
              </select>
            )}
            <select name="type" defaultValue="VACATION" className={`w-full ${input}`} aria-label="Leave type">
              {LEAVE_TYPES.map((t) => <option key={t} value={t}>{leaveLabel[t]}</option>)}
            </select>
            <div className="flex gap-2">
              <label className="flex-1 text-xs opacity-80">From<input type="date" name="startDate" required className={`w-full ${input}`} /></label>
              <label className="flex-1 text-xs opacity-80">To<input type="date" name="endDate" required className={`w-full ${input}`} /></label>
            </div>
            <input name="note" placeholder="Note (optional)" maxLength={200} className={`w-full ${input}`} aria-label="Note" />
            <button className="btn btn-primary">Add leave</button>
          </ActionForm>
        </div>
        <div className={card}>
          <h2 className="font-semibold">Upcoming leave</h2>
          {upcoming.length === 0 && <p className="text-sm opacity-60">Nobody has leave booked.</p>}
          <ul className="space-y-1 text-sm">
            {upcoming.map((l) => (
              <li key={l.id} className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${leaveColor[l.type]}`} aria-hidden />
                <span className="flex-1">
                  {l.user.name} · {leaveLabel[l.type]} · {l.startDate.toISOString().slice(0, 10)}
                  {l.endDate > l.startDate && <> → {l.endDate.toISOString().slice(0, 10)}</>}
                  {l.note && <span className="opacity-60"> · {l.note}</span>}
                </span>
                {(manager || l.userId === ctx.user.id) && (
                  <form action={deleteLeave.bind(null, l.id)}>
                    <button className="text-xs text-red-600">Cancel</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

