import { db } from "@/lib/db";
import { getCurrentContext } from "@/lib/session";
import { appUrl } from "@/lib/app-url";
import { decryptJson } from "@/lib/crypto";
import { githubEnabled } from "@/auth";
import { IntegrationLogo, type LogoId } from "@/components/integration-logo";
import type { IntegrationType } from "@/generated/prisma/client";
import { DEMO_MODE, isSharedDemoWorkspace } from "@/lib/demo";
import {
  removeAnthropicKey,
  saveAnthropicKey,
  saveCategory,
  toggleCategory,
  createToken,
  removeConnector,
  revokeToken,
  saveConnector,
  setAiTriage,
  testConnector,
} from "./actions";
import { AnthropicKeyForm, CategoryRow, ConnectorForm, CopyField, TokenCreator } from "./forms";

export const dynamic = "force-dynamic";

const card = "space-y-3 rounded-lg border border-black/10 p-4 dark:border-white/10";

const CONNECTORS: {
  type: IntegrationType;
  logo: LogoId;
  name: string;
  blurb: string;
  help: string;
  fields: { name: string; label: string; placeholder?: string; type?: string }[];
  testable: boolean;
}[] = [
  {
    type: "SLACK",
    logo: "slack",
    name: "Slack",
    blurb: "Post ticket updates to a channel.",
    help: "In Slack: create an app → Incoming Webhooks → Add New Webhook to Workspace, then paste the URL.",
    fields: [{ name: "url", label: "Incoming webhook URL", placeholder: "https://hooks.slack.com/services/…" }],
    testable: true,
  },
  {
    type: "TEAMS",
    logo: "teams",
    name: "Microsoft Teams",
    blurb: "Post ticket updates to a Teams channel.",
    help: 'In the channel: ⋯ → Workflows → "Post to a channel when a webhook request is received", then paste the URL.',
    fields: [{ name: "url", label: "Workflow webhook URL", placeholder: "https://….logic.azure.com/workflows/…" }],
    testable: true,
  },
  {
    type: "ZOOM",
    logo: "zoom",
    name: "Zoom",
    blurb: "Start a Zoom meeting from any ticket in one click.",
    help: "In the Zoom App Marketplace: Develop → Build App → Server-to-Server OAuth, add the meeting:write scope, then paste the credentials.",
    fields: [
      { name: "accountId", label: "Account ID" },
      { name: "clientId", label: "Client ID" },
      { name: "clientSecret", label: "Client secret", type: "password" },
    ],
    testable: false,
  },
  {
    type: "WEBHOOK",
    logo: "webhook",
    name: "Webhook",
    blurb: "Send signed JSON events to your own service (Zapier, n8n, your API…).",
    help: "Each request has an X-Triago-Signature header: sha256=HMAC-SHA256(secret, raw body).",
    fields: [{ name: "url", label: "Endpoint URL", placeholder: "https://example.com/hooks/triago" }],
    testable: true,
  },
];

export default async function SettingsPage() {
  const ctx = await getCurrentContext();
  const isAdmin = ctx.role === "ADMIN";
  const [tokens, integrations, categories] = await Promise.all([
    db.apiToken.findMany({ where: { userId: ctx.user.id, workspaceId: ctx.workspace.id }, orderBy: { createdAt: "desc" } }),
    db.integration.findMany({ where: { workspaceId: ctx.workspace.id } }),
    db.category.findMany({ where: { workspaceId: ctx.workspace.id }, orderBy: { name: "asc" } }),
  ]);
  const byType = new Map(integrations.map((i) => [i.type, i]));
  const webhook = byType.get("WEBHOOK");
  const webhookSecret = webhook && isAdmin ? decryptJson<{ secret: string }>(webhook.secretConfig).secret : null;
  const mcpUrl = appUrl("/api/mcp");
  const ownKey = byType.get("ANTHROPIC");
  const serverKey = Boolean(process.env.ANTHROPIC_API_KEY);
  const sharedDemo = isSharedDemoWorkspace(ctx.workspace);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="opacity-70">{ctx.workspace.name}</p>
      </header>

      {/* ---------------- Categories & SLAs ---------------- */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Categories &amp; SLAs</h2>
          <p className="text-sm opacity-70">
            Each category sets how many hours the team has to resolve a ticket. The deadline is fixed when the ticket is
            created.
          </p>
        </div>
        <div className={card}>
          {categories.map((c) => (
            <div key={c.id} className={`flex flex-wrap items-center gap-2 ${c.active ? "" : "opacity-50"}`}>
              {isAdmin ? (
                <div className="min-w-0 flex-1">
                  <CategoryRow action={saveCategory} category={c} />
                </div>
              ) : (
                <span className="flex-1">
                  {c.name} · {c.slaHours}h
                </span>
              )}
              {isAdmin && (
                <form action={toggleCategory.bind(null, c.id)}>
                  <button className="text-sm underline opacity-80">{c.active ? "Hide" : "Show"}</button>
                </form>
              )}
            </div>
          ))}
          {categories.length === 0 && <p className="text-sm opacity-70">No categories yet.</p>}
          {isAdmin && <CategoryRow action={saveCategory} />}
        </div>
      </section>

      {/* ---------------- AI assistants (MCP) ---------------- */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">AI assistants</h2>
          <p className="text-sm opacity-70">
            Triago is an MCP server. Connect Claude, ChatGPT or Grok to list, create and update tickets by chatting.
          </p>
        </div>

        <div className={card}>
          <h3 className="font-medium">1. Create an API token</h3>
          <TokenCreator action={createToken} />
          {tokens.length > 0 && (
            <ul className="divide-y divide-black/10 text-sm dark:divide-white/10">
              {tokens.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 py-2">
                  <span>
                    {t.name} <code className="opacity-60">{t.prefix}…</code>
                    <span className="ml-2 opacity-60">
                      {t.lastUsedAt ? `last used ${t.lastUsedAt.toLocaleDateString()}` : "never used"}
                    </span>
                  </span>
                  <form action={revokeToken.bind(null, t.id)}>
                    <button className="text-red-600">Revoke</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={card}>
          <h3 className="font-medium">2. Add Triago to your assistant</h3>
          <p className="text-sm opacity-70">MCP endpoint (Streamable HTTP):</p>
          <CopyField value={mcpUrl} label="MCP endpoint" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Assistant logo="claude" name="Claude Code">
              <code className="block break-all">claude mcp add --transport http triago {mcpUrl} --header &quot;Authorization: Bearer YOUR_TOKEN&quot;</code>
            </Assistant>
            <Assistant logo="claude" name="Claude (web & desktop)">
              Settings → Connectors → Add custom connector, URL: <code className="break-all">{mcpUrl}/YOUR_TOKEN</code>
            </Assistant>
            <Assistant logo="chatgpt" name="ChatGPT">
              Settings → Apps &amp; Connectors → Advanced → Developer mode → Create. URL:{" "}
              <code className="break-all">{mcpUrl}/YOUR_TOKEN</code>, authentication: none.
            </Assistant>
            <Assistant logo="grok" name="Grok (xAI API)">
              Add a remote MCP tool with <code>server_url: &quot;{mcpUrl}&quot;</code> and{" "}
              <code>authorization: &quot;Bearer YOUR_TOKEN&quot;</code>.
            </Assistant>
          </div>
          <p className="text-xs opacity-60">
            ChatGPT, Claude web and Grok connect from the internet, so they need Triago deployed on a public https URL (or a
            tunnel such as ngrok). The token-in-URL form is a secret: anyone with the link can act as you.
          </p>
        </div>
      </section>

      {/* ---------------- Connectors ---------------- */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Connectors</h2>
          <p className="text-sm opacity-70">
            {isAdmin ? "Send ticket activity to your team's tools." : "Only workspace admins can change connectors."}
          </p>
          {DEMO_MODE && (
            <p className="mt-2 rounded-md bg-amber-500/10 p-2 text-sm text-amber-800 dark:text-amber-300">
              Connectors are turned off on this public demo, so strangers can&apos;t make the server send requests to other
              sites. Self-host Triago to use Slack, Teams, Zoom and webhooks.
            </p>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {CONNECTORS.map((c) => {
            const row = byType.get(c.type);
            return (
              <div key={c.type} className={card}>
                <div className="flex items-start gap-3">
                  <IntegrationLogo id={c.logo} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium">{c.name}</h3>
                      {row && <span className="rounded bg-green-500/15 px-1.5 text-xs text-green-700 dark:text-green-400">Connected</span>}
                    </div>
                    <p className="text-sm opacity-70">{c.blurb}</p>
                  </div>
                </div>
                {isAdmin && (
                  <>
                    <p className="text-xs opacity-60">{c.help}</p>
                    <ConnectorForm
                      save={saveConnector.bind(null, c.type)}
                      test={c.testable ? testConnector.bind(null, c.type) : undefined}
                      fields={c.fields}
                      connected={Boolean(row)}
                      canTest={Boolean(row)}
                    />
                    {c.type === "WEBHOOK" && webhookSecret && (
                      <div className="space-y-1">
                        <span className="text-xs opacity-70">Signing secret</span>
                        <CopyField value={webhookSecret} label="Webhook signing secret" />
                      </div>
                    )}
                    {row && (
                      <form action={removeConnector.bind(null, c.type)}>
                        <button className="text-sm text-red-600">Disconnect</button>
                      </form>
                    )}
                  </>
                )}
              </div>
            );
          })}
          <div className={card}>
            <div className="flex items-start gap-3">
              <IntegrationLogo id="meet" />
              <div>
                <h3 className="font-medium">Google Meet</h3>
                <p className="text-sm opacity-70">
                  Every ticket has a <strong>New Meet</strong> button and lets you attach a Meet, Zoom or Teams link.
                  Attached links are posted to Slack and Teams. No setup needed.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- AI triage & sign-in ---------------- */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className={card}>
          <div className="flex items-start gap-3">
            <IntegrationLogo id="claude" />
            <div>
              <h3 className="font-medium">AI triage workflow</h3>
              <p className="text-sm opacity-70">
                On every new ticket, Claude looks for duplicates, sets priority and labels, suggests an assignee and drafts a
                first reply.
              </p>
            </div>
          </div>
          <div className="space-y-2 border-t border-black/10 pt-3 dark:border-white/10">
            <p className="text-sm font-medium">Anthropic API key</p>
            <p className="text-xs opacity-70">
              {ownKey
                ? "This workspace uses its own key. It's stored encrypted and never shown again."
                : serverKey
                  ? "Using the server's key. Add your own to bill this workspace's triage to you."
                  : "Bring your own key to turn triage on. Get one at platform.claude.com. Each triage is one short Claude request on your account."}
              {DEMO_MODE && " On this demo, saved keys are deleted at the nightly reset."}
            </p>
            {sharedDemo ? (
              <p className="text-sm text-amber-700 dark:text-amber-400">
                The shared demo workspace can&apos;t hold API keys, because everyone signed in as the demo admin would
                spend it. <a href="/signup" className="underline">Sign up</a> for your own workspace and add your key there.
              </p>
            ) : (
              isAdmin && (
                <>
                  <AnthropicKeyForm action={saveAnthropicKey} hasKey={Boolean(ownKey)} />
                  {ownKey && (
                    <form action={removeAnthropicKey}>
                      <button className="text-sm text-red-600">Remove key</button>
                    </form>
                  )}
                </>
              )
            )}
          </div>
          {isAdmin && (
            <form action={setAiTriage} className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="enabled" defaultChecked={ctx.workspace.aiTriageEnabled} />
                Run AI triage on new tickets
              </label>
              <button className="rounded-md border border-black/15 px-3 py-1 text-sm dark:border-white/20">Save</button>
            </form>
          )}
        </div>
        <div className={card}>
          <div className="flex items-start gap-3">
            <IntegrationLogo id="github" />
            <div>
              <h3 className="font-medium">Sign in with GitHub</h3>
              <p className="text-sm opacity-70">
                {githubEnabled
                  ? "Enabled. People can sign in with their GitHub account."
                  : "Not configured. Set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET on the server (see the README)."}
              </p>
              <p className="mt-1 text-xs opacity-60">
                Callback URL: <code className="break-all">{appUrl("/api/auth/callback/github")}</code>
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Assistant({ logo, name, children }: { logo: LogoId; name: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-md bg-black/[0.03] p-3 text-xs dark:bg-white/[0.04]">
      <div className="flex items-center gap-2 text-sm font-medium">
        <IntegrationLogo id={logo} size={22} /> {name}
      </div>
      <div className="leading-relaxed opacity-80">{children}</div>
    </div>
  );
}
