import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AuthForm } from "@/components/auth-form";
import { login } from "../auth-actions";

export default async function LoginPage() {
  if ((await auth())?.user) redirect("/tickets");
  return <AuthForm mode="login" action={login} />;
}
