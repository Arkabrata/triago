"use client";

import { useActionState } from "react";
import type { AdminState } from "./actions";

type Action = (prev: AdminState, fd: FormData) => Promise<AdminState>;

function TempPassword({ state }: { state: AdminState }) {
  if (!state.tempPassword) return null;
  return (
    <div className="mt-2 space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <p className="font-medium">Temporary password for {state.tempPassword.email}</p>
      <code className="block select-all rounded bg-black/5 px-2 py-1 dark:bg-white/10">{state.tempPassword.password}</code>
      <p className="text-xs opacity-70">Share it privately. It&apos;s shown only once, and they&apos;ll be asked to change it after signing in.</p>
    </div>
  );
}

function Feedback({ state }: { state: AdminState }) {
  return (
    <>
      {state.error && <p role="alert" className="mt-2 text-sm text-red-600">{state.error}</p>}
      {state.ok && !state.error && <p role="status" className="mt-2 text-sm text-green-600">{state.ok}</p>}
      <TempPassword state={state} />
    </>
  );
}

/** A form bound to an admin action, showing errors, success and one-time passwords. */
export function AdminForm({ action, children, className }: { action: Action; children: React.ReactNode; className?: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <div>
      <form action={formAction} className={className} aria-busy={pending}>
        <fieldset disabled={pending} className="contents">{children}</fieldset>
      </form>
      <Feedback state={state} />
    </div>
  );
}

/** A single button that runs an action (deactivate, reset password…), with a confirm prompt. */
export function AdminButton({ action, label, confirm, danger }: { action: Action; label: string; confirm?: string; danger?: boolean }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <div>
      <form
        action={formAction}
        onSubmit={(e) => {
          if (confirm && !window.confirm(confirm)) e.preventDefault();
        }}
      >
        <button disabled={pending} className={`text-sm underline ${danger ? "text-red-600" : "opacity-80"}`}>{label}</button>
      </form>
      <Feedback state={state} />
    </div>
  );
}

export function BulkImportForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  const r = state.bulk;
  return (
    <div className="space-y-3">
      <form action={formAction} className="flex flex-wrap items-center gap-2">
        <input type="file" name="file" required accept=".csv,.xlsx" className="text-sm" aria-label="People file" />
        <button disabled={pending} className="rounded-md bg-foreground px-3 py-1.5 text-sm text-background disabled:opacity-50">
          {pending ? "Importing…" : "Import"}
        </button>
      </form>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      {r && (
        <div className="space-y-3 text-sm" role="status">
          <p>
            <strong>{r.created}</strong> created · <strong>{r.added}</strong> added from other workspaces · <strong>{r.updated}</strong> updated ·{" "}
            <strong className={r.errors.length ? "text-red-600" : ""}>{r.errors.length}</strong> errors
          </p>
          {r.errors.length > 0 && (
            <ul className="list-disc pl-5 text-red-700 dark:text-red-400">
              {r.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
            </ul>
          )}
          {r.passwords.length > 0 && (
            <div className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="font-medium">Temporary passwords (shown once, copy them now)</p>
              <table className="w-full text-left">
                <tbody>
                  {r.passwords.map((p) => (
                    <tr key={p.email}>
                      <td className="pr-4">{p.email}</td>
                      <td><code className="select-all">{p.tempPassword}</code></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
