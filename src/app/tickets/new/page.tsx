import { NewTicketForm } from "./form";

export default function NewTicketPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">New ticket</h1>
      <NewTicketForm />
    </div>
  );
}
