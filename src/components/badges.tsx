import { priorityStyle, slaLabel, slaState, slaStyle, statusLabel, type Priority, type Status } from "@/lib/tickets";

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`rounded px-2 py-0.5 text-xs font-medium ${priorityStyle[priority]}`}>
      {priority.toLowerCase()}
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="rounded border border-black/10 px-2 py-0.5 text-xs dark:border-white/15">
      {statusLabel[status]}
    </span>
  );
}


export function SlaBadge({ ticket }: { ticket: { slaDueAt: Date | null; createdAt: Date; resolvedAt: Date | null; status: Status } }) {
  const state = slaState(ticket);
  if (state === "none") return null;
  return (
    <span className={`text-xs ${slaStyle[state]}`} title={ticket.slaDueAt ? `SLA due ${ticket.slaDueAt.toLocaleString()}` : undefined}>
      {state === "overdue" ? "⏰ " : ""}
      {slaLabel[state]}
    </span>
  );
}
