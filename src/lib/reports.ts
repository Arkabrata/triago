/**
 * Report calculations. Pure functions with no database access, so they're easy
 * to unit-test. Sprint charts replay each task's event history, so a chart for
 * any past day reflects what the board looked like at the end of that day.
 */

export const TASK_COLUMNS = ["TODO", "IN_PROGRESS", "REVIEW", "DONE"] as const;
export type Column = (typeof TASK_COLUMNS)[number];

export type TaskEventLike = { type: string; createdAt: Date; data: unknown };
export type TaskState = { status: Column; points: number; sprintId: string | null };

const DAY = 86_400_000;

/** The task's state at time `at`, or null if it didn't exist yet. Events must be in time order. */
export function stateAt(events: TaskEventLike[], at: Date): TaskState | null {
  let state: TaskState | null = null;
  for (const e of events) {
    if (e.createdAt > at) break;
    const d = (e.data ?? {}) as Record<string, unknown>;
    if (e.type === "created") {
      state = {
        status: (d.status as Column) ?? "TODO",
        points: typeof d.points === "number" ? d.points : 0,
        sprintId: (d.sprintId as string | null) ?? null,
      };
    } else if (state !== null) {
      const current: TaskState = state;
      if (e.type === "status" && typeof d.to === "string") state = { ...current, status: d.to as Column };
      else if (e.type === "points") state = { ...current, points: typeof d.to === "number" ? d.to : 0 };
      else if (e.type === "sprint") state = { ...current, sprintId: (d.to as string | null) ?? null };
    }
  }
  return state;
}

/** UTC calendar days from start to end inclusive (each at 00:00 UTC). */
export function daysBetween(start: Date, end: Date): Date[] {
  const first = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const out: Date[] = [];
  for (let t = first; t <= last; t += DAY) out.push(new Date(t));
  return out;
}

export type SprintDay = {
  day: Date;
  /** Total points in the sprint at the end of the day (scope). */
  scope: number;
  /** Points not yet done. */
  remaining: number;
  /** Ideal remaining on a straight line from starting scope to zero. */
  ideal: number;
  /** Number of tasks in each column (for cumulative flow). */
  byColumn: Record<Column, number>;
  /** False for days after `now` (shown as empty in charts). */
  elapsed: boolean;
};

/**
 * Day-by-day burndown and cumulative flow for one sprint, replayed from task events.
 * Scope changes (tasks or points added mid-sprint) move the scope line, so they show up honestly.
 */
export function sprintSeries(
  sprint: { id: string; startDate: Date; endDate: Date },
  tasks: { events: TaskEventLike[] }[],
  now: Date,
): SprintDay[] {
  const days = daysBetween(sprint.startDate, sprint.endDate);
  const out: SprintDay[] = [];
  let startScope = 0;
  days.forEach((day, i) => {
    const endOfDay = new Date(Math.min(day.getTime() + DAY - 1, now.getTime()));
    const elapsed = day.getTime() <= now.getTime();
    const byColumn: Record<Column, number> = { TODO: 0, IN_PROGRESS: 0, REVIEW: 0, DONE: 0 };
    let scope = 0;
    let remaining = 0;
    if (elapsed) {
      for (const t of tasks) {
        const s = stateAt(t.events, endOfDay);
        if (!s || s.sprintId !== sprint.id) continue;
        scope += s.points;
        if (s.status !== "DONE") remaining += s.points;
        byColumn[s.status]++;
      }
    }
    if (i === 0) startScope = scope;
    const ideal = days.length > 1 ? startScope * (1 - i / (days.length - 1)) : 0;
    out.push({ day, scope, remaining, ideal: Math.round(ideal * 10) / 10, byColumn, elapsed });
  });
  return out;
}

export type Velocity = { sprintId: string; name: string; committed: number; completed: number };

/** Committed = points in the sprint at the end of its first day; completed = points done by its end (or now). */
export function velocity(
  sprints: { id: string; name: string; startDate: Date; endDate: Date }[],
  tasks: { events: TaskEventLike[] }[],
  now: Date,
): Velocity[] {
  return sprints
    .filter((s) => s.startDate <= now)
    .map((s) => {
      const series = sprintSeries(s, tasks, now).filter((d) => d.elapsed);
      const last = series.at(-1);
      return {
        sprintId: s.id,
        name: s.name,
        committed: series[0]?.scope ?? 0,
        completed: last ? last.scope - last.remaining : 0,
      };
    });
}

// ------------------------------------------------------------------ tickets

export type TicketLike = {
  createdAt: Date;
  workStartedAt: Date | null;
  resolvedAt: Date | null;
  slaDueAt: Date | null;
  status: string;
  category: string | null;
};

const hours = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000;
const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export type TicketStats = {
  resolved: number;
  withSla: number;
  slaMet: number;
  /** Share of resolved tickets with an SLA that met it, 0–1, or null when there are none. */
  slaRate: number | null;
  avgQueue: number | null;
  avgWork: number | null;
  avgTotal: number | null;
  medianTotal: number | null;
};

/** SLA and resolution-time statistics for tickets resolved in the period. */
export function ticketStats(tickets: TicketLike[]): TicketStats {
  const done = tickets.filter((t) => t.resolvedAt);
  const withSla = done.filter((t) => t.slaDueAt);
  const met = withSla.filter((t) => t.resolvedAt! <= t.slaDueAt!);
  const totals = done.map((t) => hours(t.createdAt, t.resolvedAt!));
  return {
    resolved: done.length,
    withSla: withSla.length,
    slaMet: met.length,
    slaRate: withSla.length ? met.length / withSla.length : null,
    avgQueue: average(done.filter((t) => t.workStartedAt).map((t) => hours(t.createdAt, t.workStartedAt!))),
    avgWork: average(done.filter((t) => t.workStartedAt).map((t) => hours(t.workStartedAt!, t.resolvedAt!))),
    avgTotal: average(totals),
    medianTotal: median(totals),
  };
}

/** Per-category ticket stats, busiest category first. */
export function statsByCategory(tickets: TicketLike[]) {
  const groups = new Map<string, TicketLike[]>();
  for (const t of tickets) {
    const key = t.category ?? "No category";
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  return [...groups.entries()]
    .map(([category, list]) => ({ category, total: list.length, ...ticketStats(list) }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
}
