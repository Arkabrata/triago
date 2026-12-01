"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { AuthFormState } from "@/app/auth-actions";

const field = "w-full rounded-md border border-black/15 bg-transparent px-3 py-2 dark:border-white/20";

type Props = {
  mode: "login" | "signup";
  action: (prev: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  githubAction?: () => Promise<void>;
  initialError?: string;
  demoLogin?: { email: string; password: string };
};

export function AuthForm({ mode, action, githubAction, initialError, demoLogin }: Props) {
  const [state, formAction, pending] = useActionState(action, { error: initialError });
  const isSignup = mode === "signup";

  return (
    <div className="mx-auto max-w-sm space-y-6 pt-8">
      <h1 className="text-2xl font-semibold">{isSignup ? "Create your account" : "Sign in to Triago"}</h1>
      {demoLogin && !isSignup && (
        <div className="rounded-md border border-indigo-500/30 bg-indigo-500/10 p-3 text-sm">
          <p className="font-medium">Try the demo</p>
          <p className="opacity-80">
            Email <code>{demoLogin.email}</code> · Password <code>{demoLogin.password}</code>
          </p>
        </div>
      )}
      {githubAction && (
        <>
          <form action={githubAction}>
            <button className="flex w-full items-center justify-center gap-2 rounded-md border border-black/15 px-4 py-2 dark:border-white/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/integrations/github.svg" alt="" width={18} height={18} className="dark:invert" />
              Continue with GitHub
            </button>
          </form>
          <p className="text-center text-xs uppercase opacity-50">or</p>
        </>
      )}
      <form action={formAction} className="space-y-4">
        {isSignup && (
          <label className="block space-y-1">
            <span className="text-sm font-medium">Name</span>
            <input name="name" required autoComplete="name" className={field} />
          </label>
        )}
        <label className="block space-y-1">
          <span className="text-sm font-medium">Email</span>
          <input name="email" type="email" required autoComplete="email" className={field} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={isSignup ? 8 : undefined}
            autoComplete={isSignup ? "new-password" : "current-password"}
            className={field}
          />
        </label>
        {isSignup && (
          <label className="block space-y-1">
            <span className="text-sm font-medium">Workspace name</span>
            <input name="workspace" required placeholder="Acme Support" className={field} />
          </label>
        )}
        {state.error && (
          <p role="alert" className="text-sm text-red-600">
            {state.error}
          </p>
        )}
        <button
          disabled={pending}
          className="w-full rounded-md bg-foreground px-4 py-2 text-background disabled:opacity-50"
        >
          {pending ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
        </button>
      </form>
      <p className="text-sm opacity-80">
        {isSignup ? "Already have an account? " : "New to Triago? "}
        <Link href={isSignup ? "/login" : "/signup"} className="underline">
          {isSignup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
