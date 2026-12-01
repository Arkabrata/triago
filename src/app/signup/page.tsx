import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthForm } from "@/components/auth-form";
import { signup } from "../auth-actions";

export default async function SignupPage() {
  if ((await auth())?.user) redirect("/tickets");
  return <AuthForm mode="signup" action={signup} />;
}
