import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const workspace = await prisma.workspace.upsert({
    where: { slug: "demo" },
    update: {},
    create: { name: "Demo Workspace", slug: "demo" },
  });

  const [admin, agent, requester] = await Promise.all(
    [
      { email: "admin@triago.dev", name: "Ada Admin", role: "ADMIN" as const },
      { email: "agent@triago.dev", name: "Sam Agent", role: "AGENT" as const },
      { email: "user@triago.dev", name: "Riley Requester", role: "REQUESTER" as const },
    ].map(({ role, ...u }) =>
      prisma.user.upsert({
        where: { email: u.email },
        update: {},
        create: {
          ...u,
          memberships: { create: { role, workspaceId: workspace.id } },
        },
      }),
    ),
  );

  const labels = await Promise.all(
    [
      ["bug", "#ef4444"],
      ["feature", "#3b82f6"],
      ["billing", "#f59e0b"],
    ].map(([name, color]) =>
      prisma.label.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name } },
        update: {},
        create: { name, color, workspaceId: workspace.id },
      }),
    ),
  );

  if ((await prisma.ticket.count({ where: { workspaceId: workspace.id } })) === 0) {
    const samples = [
      { title: "Checkout page throws 500 on coupon apply", priority: "URGENT", status: "OPEN", label: 0 },
      { title: "Add dark mode to the dashboard", priority: "LOW", status: "IN_PROGRESS", label: 1 },
      { title: "Invoice shows wrong GST amount", priority: "HIGH", status: "WAITING", label: 2 },
      { title: "Password reset email not arriving", priority: "MEDIUM", status: "RESOLVED", label: 0 },
    ] as const;

    for (const [i, s] of samples.entries()) {
      await prisma.ticket.create({
        data: {
          number: i + 1,
          title: s.title,
          description: "Seeded example ticket.",
          priority: s.priority,
          status: s.status,
          workspaceId: workspace.id,
          reporterId: requester.id,
          assigneeId: i % 2 === 0 ? agent.id : admin.id,
          labels: { connect: { id: labels[s.label].id } },
          activities: { create: { type: "created", actorId: requester.id } },
        },
      });
    }
  }

  console.log("Seeded demo workspace.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
