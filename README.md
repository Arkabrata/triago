<p align="center">
  <img src="public/logo.svg" width="72" height="72" alt="Triago logo" />
</p>

<h1 align="center">Triago</h1>

<p align="center"><strong>Open-source, self-hostable ticketing with an AI triage agent, MCP server and team connectors.</strong></p>

<p align="center">
  <a href="https://github.com/Arkabrata/triago/actions/workflows/ci.yml"><img src="https://github.com/Arkabrata/triago/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license" /></a>
</p>

<p align="center">
  <a href="https://triago-pink.vercel.app"><strong>▶ Live demo</strong></a> · sign in with <code>admin@triago.dev</code> / <code>triago-demo</code>
</p>

> The demo resets every night. Connectors are turned off there. To try the AI triage agent, sign up for your own workspace and add your Anthropic API key in **Settings**.

Triago is a lightweight help desk and issue tracker for small teams. Every new ticket goes through an **AI triage workflow** that looks for duplicates, sets priority and labels, suggests an assignee and drafts a first reply. You can also manage tickets by chatting with **Claude, ChatGPT or Grok** through Triago's built-in **MCP server**, and send activity to **Slack, Microsoft Teams, Zoom, Google Meet** or any webhook.

> 🚧 Early development. See the [roadmap](#roadmap) and feel free to pick up an issue.

## Features

- **Tickets**: per-workspace numbers, status, priority, labels, assignees, comments and an append-only activity log
- **Sign-in**: email and password, or **Sign in with GitHub** (Auth.js)
- **Workspaces** with roles (admin, agent, requester)
- **AI triage agent** (Claude): finds duplicates, sets priority and labels, suggests an assignee, drafts a reply
- **MCP server** so AI assistants can list, read, create and update tickets
- **Connectors**: Slack, Microsoft Teams, signed webhooks, Zoom meetings, Google Meet and Teams meeting links
- **Personal API tokens** (stored as SHA-256 hashes) and **encrypted connector secrets** (AES-256-GCM)
- One-command Postgres via Docker Compose

## How it fits together

```mermaid
flowchart LR
  subgraph Clients
    UI[Web UI]
    AI[Claude / ChatGPT / Grok]
  end
  UI -->|Server Actions| SVC[Ticket service]
  AI -->|MCP over HTTP + API token| MCP[/api/mcp/] --> SVC
  SVC --> DB[(PostgreSQL)]
  SVC -- ticket.created --> TRIAGE[AI triage workflow]
  TRIAGE -->|tool use| CLAUDE[Claude API]
  TRIAGE -->|validated decision| SVC
  SVC -- events --> N{Connectors}
  N --> SLACK[Slack]
  N --> TEAMS[Microsoft Teams]
  N --> HOOK[Signed webhook]
  UI -->|Start meeting| ZOOM[Zoom API]
```

Every change goes through one **ticket service** ([src/lib/ticket-service.ts](src/lib/ticket-service.ts)), whether it comes from the web UI, an AI assistant over MCP or the triage agent. So every change is checked the same way, recorded in the activity log and sent to connectors. Notifications and triage run **after** the response is sent, so slow connectors never block the user.

### The AI triage workflow

When a ticket is created, Triago runs a short agent loop with Claude ([src/lib/ai/triage.ts](src/lib/ai/triage.ts)):

1. Claude reads the ticket. The ticket text is treated as untrusted data, never as instructions.
2. It calls `search_tickets` to look for possible duplicates.
3. It calls `submit_triage` with a structured decision: priority, labels, assignee, duplicate, summary and suggested reply.
4. Triago **validates** the decision before applying it. Unknown labels are dropped, only real agents can be assigned, a ticket that already has an assignee is never reassigned, and a duplicate must be a real ticket. The change is recorded in the activity log as made by "Triago AI".

The workflow uses the Anthropic SDK's tool runner with `claude-opus-5-5` at low effort, with server-side fallback if a request is refused. **Bring your own key:** each workspace admin can paste an Anthropic API key in **Settings**. It's checked against the API, stored encrypted and used only for that workspace. Otherwise the server-wide `ANTHROPIC_API_KEY` is used, if set. You can turn triage off per workspace.

## Getting started

Prerequisites: Node.js 20+ and Docker.

```bash
git clone https://github.com/Arkabrata/triago.git
cd triago
cp .env.example .env
npm install
npm run db:up        # start Postgres (port 5433)
npm run db:migrate   # create tables
npm run db:seed      # demo workspace, users and tickets
npm run dev
```

Open http://localhost:3000 and sign in with the demo account **admin@triago.dev** / **triago-demo**, or create your own account (it gets its own workspace).

Before deploying anywhere, set `AUTH_SECRET` to a random value (`npx auth secret`). It also encrypts connector secrets, so keep it stable.

## Configuration

All settings are environment variables. See [.env.example](.env.example).

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `AUTH_SECRET` | yes | Signs sessions and encrypts connector secrets |
| `APP_URL` | recommended | Public URL, used in links sent to Slack and Teams and in the MCP setup steps |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | optional | Turn on Sign in with GitHub |
| `ANTHROPIC_API_KEY` | optional | Server-wide key for AI triage. Workspaces can also bring their own key in Settings |
| `TRIAGO_AI_MODEL` | optional | Overrides the triage model (default `claude-opus-5-5`) |
| `DEMO_MODE` | optional | `true` for a public demo: blocks outbound connectors, keeps API keys out of the shared demo workspace, shows the demo login |
| `CRON_SECRET` | demo only | Protects the nightly demo reset at `/api/cron/reset` (scheduled in `vercel.json`) |

### Sign in with GitHub

1. Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App** (direct link: https://github.com/settings/applications/new).
2. Fill in:
   - **Homepage URL**: your `APP_URL`, for example `http://localhost:3000`
   - **Authorization callback URL**: `<APP_URL>/api/auth/callback/github`, for example `http://localhost:3000/api/auth/callback/github`
3. Click **Register application**, then **Generate a new client secret**.
4. Put the **Client ID** in `AUTH_GITHUB_ID` and the secret in `AUTH_GITHUB_SECRET`, then restart the server. A **Continue with GitHub** button appears on the login page.

Triago links a GitHub login to an existing account only by the user's **verified** primary GitHub email. Users who sign in with GitHub for the first time get their own workspace.

## Connect AI assistants (MCP)

Triago is a [Model Context Protocol](https://modelcontextprotocol.io) server at `<APP_URL>/api/mcp` (Streamable HTTP). Create a token under **Settings → AI assistants**, then:

| Assistant | How to connect |
|---|---|
| **Claude Code** | `claude mcp add --transport http triago <APP_URL>/api/mcp --header "Authorization: Bearer <TOKEN>"` |
| **Claude (web & desktop)** | Settings → Connectors → Add custom connector, URL `<APP_URL>/api/mcp/<TOKEN>` |
| **ChatGPT** | Settings → Apps & Connectors → Advanced → Developer mode → Create, URL `<APP_URL>/api/mcp/<TOKEN>`, authentication: none |
| **Grok (xAI API)** | Remote MCP tool with `server_url: "<APP_URL>/api/mcp"` and `authorization: "Bearer <TOKEN>"` |

**Tools:** `list_tickets`, `get_ticket`, `create_ticket`, `update_ticket`, `add_comment`, `list_members`, plus `search` and `fetch` in the format ChatGPT connectors expect.

- ChatGPT, Claude on the web and Grok connect from the internet, so Triago has to be on a public https URL (deployed, or exposed through a tunnel such as ngrok). Claude Code and other local clients can use `localhost`.
- `/api/mcp/<TOKEN>` is for clients that can't send headers. Treat that URL like a password, and revoke the token in Settings if it leaks.

## Connectors

Workspace admins set these up under **Settings → Connectors**. Secrets are encrypted at rest, and webhook URLs must be https on a public host.

| Connector | What it does | Setup |
|---|---|---|
| **Slack** | Posts ticket events to a channel | Create a Slack app → *Incoming Webhooks* → add a webhook → paste the `hooks.slack.com` URL |
| **Microsoft Teams** | Posts an Adaptive Card per event | In the channel: ⋯ → *Workflows* → "Post to a channel when a webhook request is received" → paste the URL |
| **Zoom** | "Start Zoom" button on every ticket creates a meeting and shares the link | Zoom App Marketplace → *Server-to-Server OAuth* app with the `meeting:write` scope → paste the account ID, client ID and client secret |
| **Google Meet / Teams meetings** | "New Meet" button, and paste any Meet, Zoom or Teams link onto a ticket. It's sent to Slack and Teams too | No setup |
| **Webhook** | Signed JSON events for Zapier, n8n or your own API | Paste an https URL, then verify `X-Triago-Signature: sha256=HMAC_SHA256(secret, rawBody)` |

Events: `ticket.created`, `ticket.updated`, `ticket.commented`, `ticket.triaged`, `ticket.meeting`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run db:up` | Start Postgres in Docker |
| `npm run db:migrate` | Apply Prisma migrations |
| `npm run db:seed` | Load demo data |
| `npm run db:studio` | Browse the database |

## Tech stack

Next.js 16 (App Router, Server Actions) · TypeScript · PostgreSQL · Prisma 7 · Auth.js · Anthropic SDK · MCP TypeScript SDK · Tailwind CSS · Zod

## Roadmap

- [x] Ticket CRUD, comments, activity log
- [x] Email/password and GitHub sign-in
- [x] AI triage agent (duplicates, priority, labels, assignee, draft reply)
- [x] MCP server for Claude, ChatGPT and Grok
- [x] Slack, Teams, webhook, Zoom and Google Meet connectors
- [ ] Workspace invites and Google sign-in
- [ ] OAuth for the MCP server (instead of tokens)
- [ ] Kanban board view and full-text search
- [ ] SLA timers and breach alerts
- [ ] Email-to-ticket
- [ ] Production Dockerfile and one-click deploy

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Third-party logos in `public/integrations/` come from [simple-icons](https://simpleicons.org) (CC0) and are trademarks of their owners. Slack, Microsoft Teams, ChatGPT and Grok appear as plain lettered tiles because their owners don't allow their logos in simple-icons.
