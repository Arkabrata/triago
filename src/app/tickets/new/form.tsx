"use client";

import { useActionState } from "react";
import { createTicket, type FormState } from "../actions";
import { PRIORITIES } from "@/lib/tickets";

const field = "w-full rounded-md border border-black/15 bg-transparent px-3 py-2 dark:border-white/20";

export function NewTicketForm({ categories }: { categories: { id: string; name: string; slaHours: number }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createTicket, {});

  return (
    <form action={action} className="space-y-4">
      <label className="block space-y-1">
        <span className="text-sm font-medium">Title</span>
        <input name="title" required minLength={3} maxLength={200} className={field} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Description</span>
        <textarea name="description" rows={6} className={field} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Category</span>
        <select name="category" defaultValue="" className={field}>
          <option value="">Not sure</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} (resolve within {c.slaHours}h)
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">Priority</span>
        <select name="priority" defaultValue="MEDIUM" className={field}>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p.toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button
        disabled={pending}
        className="rounded-md bg-foreground px-4 py-2 text-background disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create ticket"}
      </button>
    </form>
  );
}
