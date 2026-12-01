import bcrypt from "bcryptjs";
import type { PrismaClient } from "../generated/prisma/client";
import { DEFAULT_CATEGORIES } from "./tickets";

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

  const categories = await Promise.all(
    DEFAULT_CATEGORIES.map((c) =>
      prisma.category.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name: c.name } },
        update: {},
        create: { ...c, workspaceId: workspace.id },
      }),
    ),
  );
  const cat = (name: string) => categories.find((c) => c.name === name)!;

  if ((await prisma.ticket.count({ where: { workspaceId: workspace.id } })) > 0) return;

  const HOUR = 3_600_000;
  const ago = (h: number) => new Date(Date.now() - h * HOUR);

  type Sample = {
    title: string;
    description: string;
    priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
    status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "ON_HOLD" | "RESOLVED" | "CLOSED";
    category: string;
    label: number;
    createdHoursAgo: number;
    startedHoursAgo?: number;
    resolvedHoursAgo?: number;
    assignees: { id: string }[];
    blocked?: string;
    ai?: { aiSummary: string; aiSuggestedReply: string };
  };
  const samples: Sample[] = [
    {
      title: "Checkout page throws 500 on coupon apply",
      description: "Applying coupon SAVE10 at checkout returns a server error. Several customers reported it this morning.",
      priority: "URGENT",
      status: "IN_PROGRESS",
      category: "Bug",
      label: 0,
      createdHoursAgo: 30,
      startedHoursAgo: 26,
      assignees: [agent],
      ai: {
        aiSummary: "Checkout fails with a 500 error when a coupon is applied, affecting several customers.",
        aiSuggestedReply:
          "Thanks for flagging this! We've reproduced the checkout error with coupons and our team is on it. We'll update you here as soon as it's fixed.",
      },
    },
    {
      title: "Need access to the analytics dashboard",
      description: "Joining the growth team next week and need view access to the analytics dashboard.",
      priority: "MEDIUM",
      status: "ASSIGNED",
      category: "Access request",
      label: 1,
      createdHoursAgo: 20,
      assignees: [admin],
    },
    {
      title: "Invoice shows wrong GST amount",
      description: "Invoice #4471 shows 18% GST on an item that should be 12%.",
      priority: "HIGH",
      status: "ON_HOLD",
      category: "Bug",
      label: 2,
      createdHoursAgo: 10,
      startedHoursAgo: 8,
      assignees: [agent, admin],
      blocked: "Waiting for the tax team to confirm the correct rate",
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
      category: "Access request",
      label: 0,
      createdHoursAgo: 52,
      startedHoursAgo: 49,
      resolvedHoursAgo: 40,
      assignees: [admin],
    },
    {
      title: "Office Wi-Fi drops every afternoon",
      description: "Third floor Wi-Fi disconnects around 3pm daily for a few minutes.",
      priority: "HIGH",
      status: "OPEN",
      category: "Network",
      label: 0,
      createdHoursAgo: 3,
      assignees: [],
    },
    {
      title: "Laptop battery swelling",
      description: "My laptop's trackpad is pushing up; the battery looks swollen.",
      priority: "HIGH",
      status: "CLOSED",
      category: "Hardware",
      label: 0,
      createdHoursAgo: 96,
      startedHoursAgo: 90,
      resolvedHoursAgo: 60,
      assignees: [agent],
    },
  ];

  for (const [i, s] of samples.entries()) {
    const c = cat(s.category);
    const createdAt = ago(s.createdHoursAgo);
    await prisma.ticket.create({
      data: {
        number: i + 1,
        title: s.title,
        description: s.description,
        priority: s.priority,
        status: s.status,
        createdAt,
        categoryId: c.id,
        slaDueAt: new Date(createdAt.getTime() + c.slaHours * HOUR),
        workStartedAt: s.startedHoursAgo !== undefined ? ago(s.startedHoursAgo) : null,
        resolvedAt: s.resolvedHoursAgo !== undefined ? ago(s.resolvedHoursAgo) : null,
        isBlocked: Boolean(s.blocked),
        blockedReason: s.blocked ?? null,
        workspaceId: workspace.id,
        reporterId: requester.id,
        assignees: { connect: s.assignees.map((u) => ({ id: u.id })) },
        labels: { connect: { id: labels[s.label].id } },
        ...(s.ai ? { ...s.ai, aiTriagedAt: createdAt } : {}),
        activities: { create: { type: "created", actorId: requester.id, createdAt } },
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
