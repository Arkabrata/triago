export const STATUSES = ["OPEN", "ASSIGNED", "IN_PROGRESS", "ON_HOLD", "RESOLVED", "CLOSED", "REOPENED"] as const;
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
/** Statuses that count as "done" for SLA and time tracking. */
export const DONE_STATUSES = ["RESOLVED", "CLOSED"] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export const isDone = (s: Status) => (DONE_STATUSES as readonly string[]).includes(s);

export const statusLabel: Record<Status, string> = {
  OPEN: "Open",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  REOPENED: "Reopened",
};

export const priorityStyle: Record<Priority, string> = {
  LOW: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  MEDIUM: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  HIGH: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  URGENT: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

/** Generic starter categories every new workspace gets. Admins can edit them. */
export const DEFAULT_CATEGORIES = [
  { name: "Access request", slaHours: 24 },
  { name: "Bug", slaHours: 24 },
  { name: "Hardware", slaHours: 48 },
  { name: "Network", slaHours: 8 },
  { name: "How-to question", slaHours: 72 },
  { name: "Other", slaHours: 72 },
] as const;

const HOUR = 3_600_000;

export type SlaState = "none" | "on_track" | "due_soon" | "overdue" | "met" | "breached";

/** Where a ticket stands against its SLA deadline. "Due soon" = under 20% of the window left. */
export function slaState(t: { slaDueAt: Date | null; createdAt: Date; resolvedAt: Date | null; status: Status }, now = new Date()): SlaState {
  if (!t.slaDueAt) return "none";
  if (isDone(t.status) && t.resolvedAt) return t.resolvedAt <= t.slaDueAt ? "met" : "breached";
  const left = t.slaDueAt.getTime() - now.getTime();
  if (left < 0) return "overdue";
  const window = t.slaDueAt.getTime() - t.createdAt.getTime();
  return left < window * 0.2 ? "due_soon" : "on_track";
}

export const slaLabel: Record<SlaState, string> = {
  none: "No SLA",
  on_track: "On track",
  due_soon: "Due soon",
  overdue: "Overdue",
  met: "SLA met",
  breached: "SLA missed",
};

export const slaStyle: Record<SlaState, string> = {
  none: "opacity-60",
  on_track: "text-green-700 dark:text-green-400",
  due_soon: "text-amber-700 dark:text-amber-400",
  overdue: "text-red-700 dark:text-red-400 font-medium",
  met: "text-green-700 dark:text-green-400",
  breached: "text-red-700 dark:text-red-400",
};

/** Hours between two dates, or null if either is missing. */
export const hoursBetween = (from: Date | null, to: Date | null) =>
  from && to ? (to.getTime() - from.getTime()) / HOUR : null;

/** "3h 20m", "2d 4h", "—". Durations are wall-clock (24×7). */
export function formatHours(hours: number | null) {
  if (hours === null || Number.isNaN(hours)) return "—";
  const sign = hours < 0 ? "-" : "";
  const mins = Math.round(Math.abs(hours) * 60);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d) return `${sign}${d}d ${h}h`;
  if (h) return `${sign}${h}h ${m}m`;
  return `${sign}${m}m`;
}

/** Resolution-time breakdown for one ticket. */
export function ticketTimes(t: {
  createdAt: Date;
  workStartedAt: Date | null;
  resolvedAt: Date | null;
  committedStartAt: Date | null;
}) {
  return {
    queue: hoursBetween(t.createdAt, t.workStartedAt),
    work: hoursBetween(t.workStartedAt, t.resolvedAt),
    total: hoursBetween(t.createdAt, t.resolvedAt),
    startDelay: hoursBetween(t.committedStartAt, t.workStartedAt),
  };
}

/** Time spent waiting in the queue: final if work has started, otherwise "so far". */
export function queueTime(t: { createdAt: Date; workStartedAt: Date | null }, now = new Date()) {
  return hoursBetween(t.createdAt, t.workStartedAt ?? now);
}
