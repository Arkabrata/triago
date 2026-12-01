import { db } from "./db";
import { DEFAULT_CATEGORIES } from "./tickets";

function slugify(name: string) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "workspace";
  return `${base}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Creates a user together with a new workspace they administer. */
export function createUserWithWorkspace(input: {
  email: string;
  name: string;
  workspaceName: string;
  passwordHash?: string;
  githubId?: string;
}) {
  const { workspaceName, ...user } = input;
  return db.user.create({
    data: {
      ...user,
      memberships: {
        create: {
          role: "ADMIN",
          workspace: {
            create: {
              name: workspaceName,
              slug: slugify(workspaceName),
              categories: { create: DEFAULT_CATEGORIES.map((c) => ({ ...c })) },
              departments: { create: ["Engineering", "Finance", "Operations", "Sales", "People"].map((name) => ({ name })) },
            },
          },
        },
      },
    },
  });
}
