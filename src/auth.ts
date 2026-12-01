import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { createUserWithWorkspace } from "@/lib/users";

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

/** GitHub sign-in is enabled only when its OAuth app credentials are configured. */
export const githubEnabled = Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET);

const providers: Provider[] = [
  Credentials({
    credentials: { email: {}, password: {} },
    async authorize(raw) {
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;

      const user = await db.user.findUnique({ where: { email: parsed.data.email } });
      if (!user?.passwordHash) return null;

      const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
      return valid ? { id: user.id, email: user.email, name: user.name } : null;
    },
  }),
];
if (githubEnabled) providers.push(GitHub);

/**
 * Returns the user's primary *verified* GitHub email. We only trust verified
 * addresses so nobody can take over an account by adding someone else's
 * (unverified) email to their GitHub profile.
 */
async function verifiedGitHubEmail(accessToken: string): Promise<string | null> {
  const res = await fetch("https://api.github.com/user/emails", {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json" },
  });
  if (!res.ok) return null;
  const emails = (await res.json()) as { email: string; primary: boolean; verified: boolean }[];
  const match = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
  return match?.email.toLowerCase() ?? null;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Credentials sign-in requires JWT sessions.
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  providers,
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "github") return true;
      if (!account.access_token) return false;

      const githubId = account.providerAccountId;
      if (await db.user.findUnique({ where: { githubId } })) return true;

      const email = await verifiedGitHubEmail(account.access_token);
      if (!email) return "/login?error=github_email";

      const existing = await db.user.findUnique({ where: { email } });
      if (existing) {
        // Link GitHub to the existing account with the same verified email.
        await db.user.update({ where: { id: existing.id }, data: { githubId } });
      } else {
        const login = typeof profile?.login === "string" ? profile.login : email.split("@")[0];
        await createUserWithWorkspace({
          email,
          name: (typeof profile?.name === "string" && profile.name) || login,
          githubId,
          workspaceName: `${login}'s workspace`,
        });
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (account?.provider === "github") {
        const dbUser = await db.user.findUnique({ where: { githubId: account.providerAccountId } });
        if (dbUser) token.sub = dbUser.id;
      } else if (user?.id) {
        token.sub = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
