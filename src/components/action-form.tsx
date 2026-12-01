"use client";

import { useActionState } from "react";

type State = { error?: string; ok?: string };

/** A small form wrapper that shows a server action's error message. */
export function ActionForm({
  action,
  children,
  className,
}: {
  action: (prev: State, formData: FormData) => Promise<State>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className={className} aria-busy={pending}>
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state.ok && !state.error && (
        <p role="status" className="mt-2 text-sm text-green-600">
          {state.ok}
        </p>
      )}
    </form>
  );
}
