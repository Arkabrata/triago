import bcrypt from "bcryptjs";
import type { PrismaClient } from "../generated/prisma/client";

// Relative imports only: this file is also run by `prisma db seed` via tsx.
const DEMO_PASSWORD = "triago-demo";

/** Creates (or refreshes) the demo workspace, users, labels and sample tickets. */
export async function seedDemo(prisma: PrismaClient) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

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
        update: { passwordHash },
        create: { ...u, passwordHash, memberships: { create: { role, workspaceId: workspace.id } } },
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

  if ((await prisma.ticket.count({ where: { workspaceId: workspace.id } })) > 0) return;

  const samples = [
    {
      title: "Checkout page throws 500 on coupon apply",
      description: "Applying coupon SAVE10 at checkout returns a server error. Several customers reported it this morning.",
      priority: "URGENT",
      status: "OPEN",
      label: 0,
      ai: {
        aiSummary: "Checkout fails with a 500 error when a coupon is applied, affecting several customers.",
        aiSuggestedReply:
          "Thanks for flagging this! We've reproduced the checkout error with coupons and our team is on it. We'll update you here as soon as it's fixed.",
      },
    },
    {
      title: "Add dark mode to the dashboard",
      description: "Would love a dark theme for late-night shifts.",
      priority: "LOW",
      status: "IN_PROGRESS",
      label: 1,
    },
    {
      title: "Invoice shows wrong GST amount",
      description: "Invoice #4471 shows 18% GST on an item that should be 12%.",
      priority: "HIGH",
      status: "WAITING",
      label: 2,
      ai: {
        aiSummary: "An invoice applies the wrong GST rate (18% instead of 12%) to one item.",
        aiSuggestedReply:
          "Thanks for catching this. We're checking the tax rate on that item and will send a corrected invoice shortly.",
      },
    },
    {
      title: "Password reset email not arriving",
      description: "Requested a reset link three times, nothing in inbox or spam.",
      priority: "MEDIUM",
      status: "RESOLVED",
      label: 0,
    },
  ] as const;

  for (const [i, s] of samples.entries()) {
    await prisma.ticket.create({
      data: {
        number: i + 1,
        title: s.title,
        description: s.description,
        priority: s.priority,
        status: s.status,
        workspaceId: workspace.id,
        reporterId: requester.id,
        assigneeId: i % 2 === 0 ? agent.id : admin.id,
        labels: { connect: { id: labels[s.label].id } },
        ...("ai" in s ? { ...s.ai, aiTriagedAt: new Date() } : {}),
        activities: { create: { type: "created", actorId: requester.id } },
      },
    });
  }
}

/** Deletes every workspace and user, then re-seeds. Used by the nightly demo reset. */
export async function resetDemo(prisma: PrismaClient) {
  // Workspace deletion cascades to tickets, comments, activity, labels, tokens and connectors.
  await prisma.workspace.deleteMany({});
  await prisma.user.deleteMany({});
  await seedDemo(prisma);
}
