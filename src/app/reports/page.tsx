import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentContext } from "@/lib/session";
import { loadReports } from "@/lib/reports-data";
import { formatHours } from "@/lib/tickets";
import { GroupedBarChart, HBarChart, LineChart, StackedAreaChart, type Series } from "@/components/charts/charts";

export const dynamic = "force-dynamic";

const card = "space-y-3 rounded-lg border border-black/10 p-4 dark:border-white/10";
const PERIODS = [7, 30, 90] as const;
const fmtDay = (d: Date) => d.toISOString().slice(5, 10);
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-black/10 p-3 dark:border-white/10">
      <p className="text-xs opacity-70">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="text-xs opacity-60">{hint}</p>}
    </div>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string; project?: string; sprint?: string }>;
}) {
  const { workspace, role } = await getCurrentContext();
  if (role === "REQUESTER") redirect("/tickets");
  const sp = await searchParams;
  const days = PERIODS.includes(Number(sp.days) as 7) ? Number(sp.days) : 30;
  const r = await loadReports(workspace.id, { days, projectKey: sp.project, sprintId: sp.sprint });
  const s = r.summary;

  const link = (params: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams(
      Object.entries({ days, project: sp.project, sprint: sp.sprint, ...params }).filter(([, v]) => v !== undefined && v !== "") as [string, string][],
    );
    return `/reports?${p}`;
  };

  const burndownSeries: Series[] = [
    { key: "remaining", label: "Remaining points", color: "var(--series-1)" },
    { key: "scope", label: "Scope", color: "var(--series-2)" },
    { key: "ideal", label: "Ideal", color: "var(--chart-neutral)", dashed: true },
  ];
  const cfdSeries: Series[] = [
    { key: "DONE", label: "Done", color: "var(--series-3)" },
    { key: "REVIEW", label: "Review", color: "var(--series-4)" },
    { key: "IN_PROGRESS", label: "In progress", color: "var(--series-2)" },
    { key: "TODO", label: "To do", color: "var(--series-1)" },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Reports</h1>
        <nav className="flex gap-2 text-sm" aria-label="Period">
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={link({ days: p })}
              className={`rounded-full border px-3 py-1 ${days === p ? "border-foreground bg-foreground text-background" : "border-black/15 dark:border-white/20"}`}
            >
              Last {p} days
            </Link>
          ))}
        </nav>
      </header>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Open tickets" value={String(s.open)} hint={`${s.created} created in period`} />
        <Stat label="Overdue now" value={String(s.overdue)} hint="past their SLA" />
        <Stat label="SLA met" value={pct(s.slaRate)} hint={`${s.slaMet} of ${s.withSla} resolved`} />
        <Stat label="Median resolution" value={formatHours(s.medianTotal)} hint={`${s.resolved} resolved`} />
        <Stat label="Avg wait before work" value={formatHours(s.avgQueue)} hint="created → in progress" />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className={card}>
          <h2 className="font-semibold">Tickets by category</h2>
          <p className="text-xs opacity-70">Created in the last {days} days</p>
          {r.byCategory.length ? (
            <HBarChart
              caption={`Tickets created per category, last ${days} days`}
              series={[{ key: "total", label: "Tickets", color: "var(--series-1)" }]}
              rows={r.byCategory.map((c) => ({ label: c.category, values: { total: c.total } }))}
            />
          ) : (
            <p className="text-sm opacity-60">No tickets in this period.</p>
          )}
        </div>
        <div className={card}>
          <h2 className="font-semibold">Team workload</h2>
          <p className="text-xs opacity-70">Open tickets and tasks assigned to each person right now</p>
          <HBarChart
            caption="Open tickets and tasks per person"
            series={[
              { key: "tickets", label: "Tickets", color: "var(--series-1)" },
              { key: "tasks", label: "Tasks", color: "var(--series-2)" },
            ]}
            rows={r.workload.map((w) => ({ label: w.name, values: { tickets: w.tickets, tasks: w.tasks } }))}
          />
        </div>
      </section>

      <section className={card}>
        <h2 className="font-semibold">SLA and resolution time by category</h2>
        <p className="text-xs opacity-70">Tickets resolved in the last {days} days. Times are 24×7 wall-clock.</p>
        {r.slaByCategory.length === 0 ? (
          <p className="text-sm opacity-60">Nothing resolved in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm tabular-nums">
              <thead>
                <tr className="text-xs opacity-70">
                  <th className="py-1 pr-3 font-medium">Category</th>
                  <th className="py-1 pr-3 text-right font-medium">Resolved</th>
                  <th className="py-1 pr-3 text-right font-medium">SLA met</th>
                  <th className="py-1 pr-3 text-right font-medium">Avg wait</th>
                  <th className="py-1 pr-3 text-right font-medium">Avg work</th>
                  <th className="py-1 pr-3 text-right font-medium">Avg total</th>
                </tr>
              </thead>
              <tbody>
                {r.slaByCategory.map((c) => (
                  <tr key={c.category} className="border-t border-black/5 dark:border-white/10">
                    <td className="py-1.5 pr-3">{c.category}</td>
                    <td className="py-1.5 pr-3 text-right">{c.resolved}</td>
                    <td className={`py-1.5 pr-3 text-right ${c.slaRate !== null && c.slaRate < 0.8 ? "text-red-700 dark:text-red-400" : ""}`}>
                      {pct(c.slaRate)}
                    </td>
                    <td className="py-1.5 pr-3 text-right">{formatHours(c.avgQueue)}</td>
                    <td className="py-1.5 pr-3 text-right">{formatHours(c.avgWork)}</td>
                    <td className="py-1.5 pr-3 text-right">{formatHours(c.avgTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Sprints{r.project && <span className="font-normal opacity-70"> · {r.project.name}</span>}</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            {r.projects.map((p) => (
              <Link
                key={p.key}
                href={link({ project: p.key, sprint: undefined })}
                className={`rounded-full border px-3 py-1 ${r.project?.key === p.key ? "border-foreground bg-foreground text-background" : "border-black/15 dark:border-white/20"}`}
              >
                {p.key}
              </Link>
            ))}
          </div>
        </div>
        {!r.sprintData ? (
          <p className="text-sm opacity-60">No sprints yet. Create one on a project board to see burndown and velocity.</p>
        ) : (
          <>
            <nav className="flex flex-wrap gap-2 text-sm" aria-label="Sprint">
              {r.projects
                .find((p) => p.key === r.project?.key)
                ?.sprints.map((sprint) => (
                  <Link
                    key={sprint.id}
                    href={link({ project: r.project!.key, sprint: sprint.id })}
                    className={`rounded-full border px-3 py-1 ${r.sprintData!.sprint.id === sprint.id ? "border-foreground bg-foreground text-background" : "border-black/15 dark:border-white/20"}`}
                  >
                    {sprint.name}
                  </Link>
                ))}
            </nav>
            <div className="grid gap-6 lg:grid-cols-2">
              <div className={card}>
                <h3 className="font-semibold">Burndown · {r.sprintData.sprint.name}</h3>
                <p className="text-xs opacity-70">Story points left at the end of each day. A rising scope line means work was added mid-sprint.</p>
                <LineChart
                  caption={`Burndown for ${r.sprintData.sprint.name}`}
                  series={burndownSeries}
                  rows={r.sprintData.series.map((d) => ({
                    label: fmtDay(d.day),
                    values: { remaining: d.elapsed ? d.remaining : null, scope: d.elapsed ? d.scope : null, ideal: d.ideal },
                  }))}
                />
              </div>
              <div className={card}>
                <h3 className="font-semibold">Cumulative flow · {r.sprintData.sprint.name}</h3>
                <p className="text-xs opacity-70">Tasks in each column per day. A widening middle band means work is piling up.</p>
                <StackedAreaChart
                  caption={`Cumulative flow for ${r.sprintData.sprint.name}`}
                  series={cfdSeries}
                  rows={r.sprintData.series.map((d) => ({
                    label: fmtDay(d.day),
                    values: Object.fromEntries(cfdSeries.map((c) => [c.key, d.elapsed ? d.byColumn[c.key as "TODO"] : null])),
                  }))}
                />
              </div>
              <div className={`${card} lg:col-span-2`}>
                <h3 className="font-semibold">Velocity</h3>
                <p className="text-xs opacity-70">Points planned at the start of each sprint vs points finished by its end.</p>
                <GroupedBarChart
                  caption="Committed vs completed points per sprint"
                  series={[
                    { key: "committed", label: "Committed", color: "var(--series-1)" },
                    { key: "completed", label: "Completed", color: "var(--series-2)" },
                  ]}
                  rows={r.sprintData.velocity.map((v) => ({ label: v.name, values: { committed: v.committed, completed: v.completed } }))}
                />
              </div>
            </div>
          </>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold">Blocked work</h2>
        {r.blockedTickets.length === 0 && r.waitingTasks.length === 0 && <p className="text-sm opacity-60">Nothing is blocked.</p>}
        <ul className="space-y-1 text-sm">
          {r.blockedTickets.map((t) => (
            <li key={`t${t.number}`}>
              ⛔ <Link href={`/tickets/${t.number}`} className="underline">#{t.number} {t.title}</Link>
              {t.blockedReason && <span className="opacity-70"> · {t.blockedReason}</span>}
              {t.blockedUntil && <span className="opacity-60"> · expected {t.blockedUntil.toISOString().slice(0, 10)}</span>}
            </li>
          ))}
          {r.waitingTasks.map((t) => (
            <li key={`${t.project.key}-${t.number}`}>
              ⏳ <Link href={`/projects/${t.project.key}/tasks/${t.number}`} className="underline">{t.project.key}-{t.number} {t.title}</Link>
              <span className="opacity-70"> · waiting on {t.blockedBy.map((b) => `${t.project.key}-${b.number}`).join(", ")}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
