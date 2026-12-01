import { getCurrentContext } from "@/lib/session";
import { NewTicketForm } from "./form";

export default async function NewTicketPage() {
  await getCurrentContext(); // redirects to /login when signed out
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">New ticket</h1>
      <NewTicketForm />
    </div>
  );
}
