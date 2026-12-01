import { redirect } from "next/navigation";
import { githubEnabled } from "@/auth";
import { getSessionUser } from "@/lib/session";
import { AuthForm } from "@/components/auth-form";
import { signup, loginWithGitHub } from "../auth-actions";

const ERRORS: Record<string, string> = {
  github_email: "Your GitHub account has no verified email address. Verify one on GitHub and try again.",
  AccessDenied: "Sign-in was cancelled or denied.",
  OAuthAccountNotLinked: "That email is already linked to another sign-in method.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getSessionUser()) redirect("/tickets");
  const { error } = await searchParams;
  return (
    <AuthForm
      mode="signup"
      action={signup}
      githubAction={githubEnabled ? loginWithGitHub : undefined}
      initialError={error ? (ERRORS[error] ?? "Sign-in failed. Please try again.") : undefined}
    />
  );
}
