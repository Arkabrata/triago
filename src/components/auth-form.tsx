"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { AuthFormState } from "@/app/auth-actions";

const field = "field w-full";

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
    <div className="ios-card animate-rise mx-auto max-w-sm space-y-5 p-6 sm:mt-6 sm:p-8">
      <h1 className="text-[28px] font-bold tracking-tight sm:text-3xl">{isSignup ? "Create your account" : "Sign in to Triago"}</h1>
      {demoLogin && !isSignup && (
        <div className="rounded-xl bg-accent/10 ring-1 ring-accent/20 p-3 text-sm">
          <p className="font-medium">Try the demo</p>
          <p className="opacity-80">
            Email <code>{demoLogin.email}</code> · Password <code>{demoLogin.password}</code>
          </p>
        </div>
      )}
      {githubAction && (
        <>
          <form action={githubAction}>
            <button className="btn btn-secondary w-full !py-2.5">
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
          className="btn btn-primary w-full !py-2.5"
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
