import { auth } from "@/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Streams an attachment to a signed-in member of the ticket's workspace. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const attachment = await db.attachment.findUnique({
    where: { id: (await params).id },
    include: { ticket: { select: { workspaceId: true } } },
  });
  const member =
    attachment &&
    (await db.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId: attachment.ticket.workspaceId } },
    }));
  if (!attachment || !member) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(attachment.data), {
    headers: {
      "Content-Type": attachment.contentType,
      "Content-Length": String(attachment.size),
      // Images open inline; PDFs download. Uploads are type-checked, and nosniff stops browsers guessing.
      "Content-Disposition": `${attachment.contentType.startsWith("image/") ? "inline" : "attachment"}; filename="${attachment.filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
