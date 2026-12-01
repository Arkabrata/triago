import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { NewTicketForm } from "./form";

export default async function NewTicketPage() {
  const { workspace } = await getCurrentContext(); // redirects to /login when signed out
  const categories = await db.category.findMany({
    where: { workspaceId: workspace.id, active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slaHours: true },
  });
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-[28px] font-bold tracking-tight sm:text-3xl">New ticket</h1>
      <NewTicketForm categories={categories} />
    </div>
  );
}
