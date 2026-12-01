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

  const departments = await Promise.all(
    ["Engineering", "Finance", "Operations", "Sales", "People"].map((name) =>
      prisma.department.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name } },
        update: {},
        create: { name, workspaceId: workspace.id },
      }),
    ),
  );
  const dept = (name: string) => departments.find((d) => d.name === name)!.id;
  const profiles: [string, object][] = [
    [admin.id, { title: "IT manager", departmentId: dept("Engineering"), employeeId: "E-1001", skills: ["Planning", "Security"] }],
    [agent.id, { title: "Support engineer", departmentId: dept("Engineering"), employeeId: "E-1002", skills: ["Networking", "Laptops", "Accounts"] }],
    [requester.id, { title: "Accountant", departmentId: dept("Finance"), employeeId: "E-2040" }],
  ];
  for (const [userId, data] of profiles) {
    await prisma.membership.update({ where: { userId_workspaceId: { userId, workspaceId: workspace.id } }, data });
  }
  if ((await prisma.leave.count({ where: { workspaceId: workspace.id } })) === 0) {
    const day = (offset: number) => {
      const d = new Date();
      d.setUTCHours(0, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() + offset);
      return d;
    };
    await prisma.leave.createMany({
      data: [
        { type: "VACATION", startDate: day(4), endDate: day(8), note: "Family trip", userId: agent.id, createdById: agent.id, workspaceId: workspace.id },
        { type: "PERSONAL", startDate: day(11), endDate: day(11), userId: admin.id, createdById: admin.id, workspaceId: workspace.id },
      ],
    });
  }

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

  if ((await prisma.project.count({ where: { workspaceId: workspace.id } })) === 0) {
    await seedProjects(prisma, workspace.id, { admin, agent });
  }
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

/** Demo projects with sprints and a realistic, backdated task history. */
async function seedProjects(
  prisma: PrismaClient,
  workspaceId: string,
  people: { admin: { id: string }; agent: { id: string } },
) {
  const DAY = 86_400_000;
  const daysAgo = (d: number) => new Date(Date.now() - d * DAY);
  const { admin, agent } = people;

  const web = await prisma.project.create({
    data: {
      key: "WEB",
      name: "Website relaunch",
      description: "New marketing site with faster checkout and a refreshed design system.",
      ownerId: admin.id,
      workspaceId,
    },
  });
  const s1 = await prisma.sprint.create({
    data: { name: "Sprint 1", goal: "Design system and new homepage", startDate: daysAgo(20), endDate: daysAgo(7), projectId: web.id },
  });
  const s2 = await prisma.sprint.create({
    data: { name: "Sprint 2", goal: "Checkout and performance", startDate: daysAgo(6), endDate: daysAgo(-8), projectId: web.id },
  });

  type Step = [daysAgo: number, status: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE"];
  type Seed = {
    title: string;
    points: number | null;
    sprint: string | null;
    created: number;
    steps: Step[];
    priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
    labels?: string[];
    who?: { id: string }[];
    subtasks?: [string, boolean][];
    due?: number;
    addedMidSprint?: boolean;
  };
  const tasks: Seed[] = [
    // Sprint 1 (finished)
    { title: "Define colour and type tokens", points: 3, sprint: s1.id, created: 20, steps: [[19, "IN_PROGRESS"], [17, "REVIEW"], [16, "DONE"]], labels: ["design"], who: [agent] },
    { title: "Build button and input components", points: 5, sprint: s1.id, created: 20, steps: [[17, "IN_PROGRESS"], [13, "REVIEW"], [12, "DONE"]], labels: ["frontend"], who: [agent] },
    { title: "New homepage hero", points: 8, sprint: s1.id, created: 20, steps: [[15, "IN_PROGRESS"], [10, "REVIEW"], [8, "DONE"]], labels: ["frontend", "design"], who: [admin] },
    { title: "Accessibility audit of components", points: 3, sprint: s1.id, created: 14, steps: [[11, "IN_PROGRESS"], [9, "DONE"]], labels: ["a11y"], who: [agent], addedMidSprint: true },
    // Sprint 2 (active)
    {
      title: "Redesign checkout flow",
      points: 8,
      sprint: s2.id,
      created: 6,
      steps: [[5, "IN_PROGRESS"], [2, "REVIEW"]],
      priority: "HIGH",
      labels: ["frontend", "checkout"],
      who: [agent, admin],
      subtasks: [["Wireframes", true], ["Address form", true], ["Payment step", true], ["Order summary", false]],
    },
    { title: "Coupon code validation API", points: 5, sprint: s2.id, created: 6, steps: [[4, "IN_PROGRESS"], [1, "DONE"]], priority: "URGENT", labels: ["api", "checkout"], who: [agent] },
    { title: "Lazy-load product images", points: 3, sprint: s2.id, created: 6, steps: [[3, "IN_PROGRESS"]], labels: ["performance"], who: [admin], due: -2 },
    { title: "Add order confirmation email", points: 5, sprint: s2.id, created: 6, steps: [], labels: ["email"], who: [agent], due: -5 },
    { title: "Checkout analytics events", points: 2, sprint: s2.id, created: 3, steps: [], labels: ["analytics"], addedMidSprint: true },
    { title: "Lighthouse score above 90", points: 3, sprint: s2.id, created: 6, steps: [[2, "IN_PROGRESS"], [0.5, "DONE"]], labels: ["performance"], who: [admin] },
    // Backlog
    { title: "Dark mode for the storefront", points: 8, sprint: null, created: 12, steps: [], priority: "LOW", labels: ["design"] },
    { title: "Wishlist page", points: 5, sprint: null, created: 9, steps: [], labels: ["frontend"] },
    { title: "Migrate blog to the new CMS", points: null, sprint: null, created: 4, steps: [], labels: ["content"] },
  ];

  const ids: string[] = [];
  for (const [i, t] of tasks.entries()) {
    const status = t.steps.at(-1)?.[1] ?? "TODO";
    const events = [
      // Tasks planned into a sprint get added on sprint start; mid-sprint additions are scope changes.
      { type: "created", createdAt: daysAgo(t.created), actorId: admin.id, data: { status: "TODO", points: t.points, sprintId: t.sprint } },
      ...t.steps.map(([d, to], j) => ({
        type: "status",
        createdAt: daysAgo(d),
        actorId: (t.who?.[0] ?? admin).id,
        data: { from: j === 0 ? "TODO" : t.steps[j - 1][1], to },
      })),
    ];
    const task = await prisma.task.create({
      data: {
        number: i + 1,
        title: t.title,
        status,
        priority: t.priority ?? "MEDIUM",
        storyPoints: t.points,
        labels: t.labels ?? [],
        position: (i + 1) * 1000,
        createdAt: daysAgo(t.created),
        completedAt: status === "DONE" ? daysAgo(t.steps.at(-1)![0]) : null,
        dueDate: t.due !== undefined ? daysAgo(t.due) : null,
        projectId: web.id,
        sprintId: t.sprint,
        reporterId: admin.id,
        assignees: { connect: (t.who ?? []).map((u) => ({ id: u.id })) },
        subtasks: { create: (t.subtasks ?? []).map(([title, done], position) => ({ title, done, position })) },
        events: { create: events },
      },
    });
    ids.push(task.id);
  }
  // "Order confirmation email" waits on "Redesign checkout flow".
  await prisma.task.update({ where: { id: ids[7] }, data: { blockedBy: { connect: { id: ids[4] } } } });
  await prisma.taskComment.create({
    data: { body: "Payment step is in review. Order summary next.", taskId: ids[4], authorId: agent.id, createdAt: daysAgo(1) },
  });

  const it = await prisma.project.create({
    data: {
      key: "IT",
      name: "Laptop refresh",
      description: "Replace laptops older than four years across the office.",
      ownerId: agent.id,
      workspaceId,
    },
  });
  for (const [i, [title, status]] of (
    [
      ["Inventory current laptops", "DONE"],
      ["Get quotes from three vendors", "IN_PROGRESS"],
      ["Set up imaging for new machines", "TODO"],
      ["Schedule swaps with each team", "TODO"],
    ] as const
  ).entries()) {
    await prisma.task.create({
      data: {
        number: i + 1,
        title,
        status,
        workType: "INTERNAL",
        position: (i + 1) * 1000,
        projectId: it.id,
        reporterId: agent.id,
        assignees: { connect: { id: agent.id } },
        completedAt: status === "DONE" ? daysAgo(2) : null,
        events: { create: { type: "created", actorId: agent.id, data: { status, points: null, sprintId: null } } },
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
