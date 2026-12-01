import { priorityStyle, statusLabel, type Priority, type Status } from "@/lib/tickets";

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
