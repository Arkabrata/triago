"use client";

import { useActionState, useState } from "react";
import type { SettingsState } from "./actions";

const input = "field w-full";
const primary = "btn btn-primary";
const secondary = "btn btn-secondary";

type Action = (prev: SettingsState, formData: FormData) => Promise<SettingsState>;

function Feedback({ state }: { state: SettingsState }) {
  if (state.error) return <p role="alert" className="text-sm text-red-600">{state.error}</p>;
  if (state.ok) return <p role="status" className="text-sm text-green-600">{state.ok}</p>;
  return null;
}

export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-2">
      <input readOnly value={value} aria-label={label} className={`${input} font-mono text-xs`} onFocus={(e) => e.target.select()} />
      <button
        type="button"
        className={secondary}
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function TokenCreator({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <div className="space-y-3">
      <form action={formAction} className="flex gap-2">
        <input name="name" placeholder="Token name, e.g. Claude Desktop" className={input} maxLength={80} />
        <button disabled={pending} className={primary}>Create token</button>
      </form>
      {state.token && (
        <div className="space-y-1 rounded-xl bg-amber-500/12 ring-1 ring-amber-500/25 p-3">
          <p className="text-sm font-medium">Copy this token now. You won&apos;t be able to see it again.</p>
          <CopyField value={state.token} label="New API token" />
        </div>
      )}
    </div>
  );
}

export function ConnectorForm({
  save,
  test,
  fields,
  connected,
  canTest,
}: {
  save: Action;
  test?: Action;
  fields: { name: string; label: string; placeholder?: string; type?: string }[];
  connected: boolean;
  canTest: boolean;
}) {
  const [saveState, saveAction, saving] = useActionState(save, {});
  const [testState, testAction, testing] = useActionState(test ?? (async () => ({})), {});
  return (
    <div className="space-y-2">
      <form action={saveAction} className="space-y-2">
        {fields.map((f) => (
          <label key={f.name} className="block space-y-1">
            <span className="text-xs opacity-70">{f.label}</span>
            <input
              name={f.name}
              type={f.type ?? "text"}
              required
              placeholder={connected ? "•••••••• (saved, enter a new value to replace)" : f.placeholder}
              className={input}
              autoComplete="off"
            />
          </label>
        ))}
        <div className="flex gap-2">
          <button disabled={saving} className={primary}>{connected ? "Update" : "Connect"}</button>
          {test && canTest && (
            <button formAction={testAction} formNoValidate disabled={testing} className={secondary}>
              Send test
            </button>
          )}
        </div>
      </form>
      <Feedback state={saveState} />
      <Feedback state={testState} />
    </div>
  );
}

export function AnthropicKeyForm({ action, hasKey }: { action: Action; hasKey: boolean }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <div className="space-y-2">
      <form action={formAction} className="flex gap-2">
        <input
          name="apiKey"
          type="password"
          required
          autoComplete="off"
          placeholder={hasKey ? "•••••••• saved. Paste a new key to replace it" : "sk-ant-…"}
          aria-label="Anthropic API key"
          className={input}
        />
        <button disabled={pending} className={primary}>{pending ? "Checking…" : "Save key"}</button>
      </form>
      <Feedback state={state} />
    </div>
  );
}

export function CategoryRow({
  action,
  category,
  toggle,
}: {
  action: Action;
  category?: { id: string; name: string; slaHours: number };
  /** Optional Hide/Show button, submitted with its own server action. */
  toggle?: { action: () => Promise<void>; label: string };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <div>
      {/* Phones: name on its own line, controls below. Wider screens: one row. */}
      <form action={formAction} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        {category && <input type="hidden" name="id" value={category.id} />}
        <input
          name="name"
          defaultValue={category?.name}
          placeholder="New category"
          required
          className="field w-full min-w-0 basis-full sm:flex-1 sm:basis-auto"
          aria-label="Category name"
        />
        <input
          name="slaHours"
          type="number"
          min={1}
          max={2160}
          defaultValue={category?.slaHours ?? 24}
          className="field w-24 shrink-0"
          aria-label="SLA hours"
        />
        <span className="text-xs opacity-60">hours</span>
        <button disabled={pending} className={`${secondary} ml-auto sm:ml-0`}>{category ? "Save" : "Add"}</button>
        {toggle ? (
          <button formAction={toggle.action} formNoValidate className="px-1 text-sm text-accent">
            {toggle.label}
          </button>
        ) : (
          // Same width as "Hide", so the hours boxes line up on wide screens.
          <span aria-hidden className="invisible hidden px-1 text-sm sm:inline">Hide</span>
        )}
      </form>
      <Feedback state={state} />
    </div>
  );
}
