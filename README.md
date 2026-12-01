<a href="https://triago-pink.vercel.app"><img src="docs/banner.jpg" alt="Triago: the open-source IT helpdesk and project tracker, with an AI triage agent built in" width="100%"></a>

<p align="center">
  <a href="https://github.com/Arkabrata/triago/actions/workflows/ci.yml"><img src="https://github.com/Arkabrata/triago/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-0a84ff" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs" alt="Next.js 16">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/PostgreSQL-Prisma_7-4169e1?logo=postgresql&logoColor=white" alt="PostgreSQL with Prisma 7">
  <img src="https://img.shields.io/badge/MCP-Claude_·_ChatGPT_·_Grok-6366f1" alt="MCP server">
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-30d158" alt="PRs welcome"></a>
</p>

<h3 align="center">
  <a href="https://triago-pink.vercel.app">▶ Try the live demo</a>
  &nbsp;·&nbsp; <a href="#-quick-start">Quick start</a>
  &nbsp;·&nbsp; <a href="#-features">Features</a>
  &nbsp;·&nbsp; <a href="#-ai-assistants-mcp">AI assistants</a>
</h3>

<p align="center">Demo login: <code>admin@triago.dev</code> / <code>triago-demo</code> · resets nightly</p>

<br>

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/tickets-dark.png"><img src="docs/screenshots/tickets-light.png" alt="Triago ticket queue with SLA states, priorities and assignees"></picture></p>

<br>

## Why Triago

Most helpdesks are either heavy enterprise suites or bare issue trackers. **Triago** is a fast, self-hostable home for a team that supports the rest of an organisation: requests with real SLAs, project work on a Kanban board, the people doing it, and an **AI agent that triages every new ticket** before a human opens it.

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>⏱ Built for support teams</h3>
      SLA categories, live breach warnings, wait and work time on every ticket, approvers, blocked states and a team calendar with leave.
    </td>
    <td width="33%" valign="top">
      <h3>✦ AI-native</h3>
      Claude finds duplicates, sets priority and category, suggests an assignee and drafts a reply. Claude, ChatGPT and Grok can also work your queue over <b>MCP</b>.
    </td>
    <td width="33%" valign="top">
      <h3>🔓 Open and yours</h3>
      MIT licensed, one Postgres database, deploy anywhere. Bring your own Anthropic key, or run without AI at all.
    </td>
  </tr>
</table>

## ✨ Features

<table>
  <tr>
    <td width="55%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/ticket-dark.png"><img src="docs/screenshots/ticket-light.png" alt="A ticket with SLA, time tracking, blocked state and AI triage"></picture></td>
    <td valign="top">
      <h3>Tickets that keep their promises</h3>
      <ul>
        <li>Categories with <b>SLA hours</b> and a live state: on track, due soon, overdue, met, missed</li>
        <li><b>Time tracking</b>: wait before work, work time, total, and delay against a committed start</li>
        <li>Multiple assignees, an optional approver, a <b>blocked</b> flag with reason and date</li>
        <li>Image and PDF attachments, Zoom / Meet / Teams links, an activity log</li>
        <li>Views for open work, mine, unassigned, overdue and blocked</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>Projects on a real Kanban board</h3>
      <ul>
        <li><b>Drag and drop</b> between To do, In progress, Review and Done</li>
        <li><b>Sprints</b> with goals and dates, a backlog, story points per column</li>
        <li>Subtask checklists and <b>dependencies</b> with loop detection</li>
        <li>Every move is recorded, so reports can replay history</li>
      </ul>
    </td>
    <td width="55%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/board-dark.png"><img src="docs/screenshots/board-light.png" alt="Kanban board with sprints, story points and labels"></picture></td>
  </tr>
  <tr>
    <td width="55%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/sprints-dark.png"><img src="docs/screenshots/sprints-light.png" alt="Burndown, cumulative flow and velocity charts"></picture></td>
    <td valign="top">
      <h3>Reports you can trust</h3>
      <ul>
        <li><b>Burndown, cumulative flow and velocity</b>, rebuilt from task history, so mid-sprint scope changes show honestly</li>
        <li>SLA met rate and resolution time by category</li>
        <li>Team workload and blocked work at a glance</li>
        <li>Accessible charts: legends, hover values and a data table for each</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>People, roles and the team</h3>
      <ul>
        <li>Roles: <b>Admin, Team lead, Team member, Employee</b> (employees see only their own requests)</li>
        <li>User admin, departments, <b>CSV / Excel bulk upload</b>, one-time temporary passwords</li>
        <li>Skills, workload, <b>leave</b> and a monthly team calendar</li>
        <li>Notifications in-app, by email and by <b>browser push</b></li>
      </ul>
    </td>
    <td width="55%"><img src="docs/screenshots/team-light.png" alt="Team roster with skills, workload and a leave calendar"></td>
  </tr>
</table>

### 📱 Feels native on your phone

An iOS-inspired interface with a translucent header, a bottom tab bar, grouped cards, smooth page transitions and loading skeletons. Light and dark mode follow your device.

<p align="center">
  <img src="docs/screenshots/mobile-tickets-light.png" alt="Ticket list on a phone" width="24%">
  &nbsp;
  <img src="docs/screenshots/mobile-board-light.png" alt="Kanban board on a phone" width="24%">
  &nbsp;
  <img src="docs/screenshots/mobile-ticket-dark.png" alt="Ticket detail on a phone in dark mode" width="24%">
  &nbsp;
  <img src="docs/screenshots/mobile-tickets-dark.png" alt="Ticket list on a phone in dark mode" width="24%">
</p>

## ✦ The AI triage agent

When a ticket is created, Triago runs a short agent loop with Claude ([src/lib/ai/triage.ts](src/lib/ai/triage.ts)):

1. Claude reads the ticket. The ticket text is treated as untrusted data, never as instructions.
2. It calls `search_tickets` to look for possible duplicates.
3. It calls `submit_triage` with a structured decision: priority, labels, assignee, duplicate, summary and suggested reply.
4. Triago **validates** the decision before applying it. Unknown labels are dropped, only real agents can be assigned, a ticket that already has an assignee is never reassigned, and a duplicate must be a real ticket. The change is recorded in the activity log as made by "Triago AI".

The workflow uses the Anthropic SDK's tool runner with `claude-opus-5-5` at low effort, with server-side fallback if a request is refused. **Bring your own key:** each workspace admin can paste an Anthropic API key in **Settings**. It's checked against the API, stored encrypted and used only for that workspace. Otherwise the server-wide `ANTHROPIC_API_KEY` is used, if set. You can turn triage off per workspace.

## 🤖 AI assistants (MCP)

Triago is a [Model Context Protocol](https://modelcontextprotocol.io) server at `<APP_URL>/api/mcp` (Streamable HTTP). Create a token under **Settings → AI assistants**, then:

| Assistant | How to connect |
|---|---|
| **Claude Code** | `claude mcp add --transport http triago <APP_URL>/api/mcp --header "Authorization: Bearer <TOKEN>"` |
| **Claude (web & desktop)** | Settings → Connectors → Add custom connector, URL `<APP_URL>/api/mcp/<TOKEN>` |
| **ChatGPT** | Settings → Apps & Connectors → Advanced → Developer mode → Create, URL `<APP_URL>/api/mcp/<TOKEN>`, authentication: none |
| **Grok (xAI API)** | Remote MCP tool with `server_url: "<APP_URL>/api/mcp"` and `authorization: "Bearer <TOKEN>"` |

**Tools:** `list_tickets`, `get_ticket`, `create_ticket`, `update_ticket`, `add_comment`, `list_categories`, `list_members`, `list_projects`, `list_tasks`, `create_task`, `update_task`, plus `search` and `fetch` in the format ChatGPT connectors expect. Tools act as the token's owner and follow their role (employees only see their own requests).

- ChatGPT, Claude on the web and Grok connect from the internet, so Triago has to be on a public https URL (deployed, or exposed through a tunnel such as ngrok). Claude Code and other local clients can use `localhost`.
- `/api/mcp/<TOKEN>` is for clients that can't send headers. Treat that URL like a password, and revoke the token in Settings if it leaks.

## 🔌 Connectors

Workspace admins set these up under **Settings → Connectors**. Secrets are encrypted at rest, and webhook URLs must be https on a public host.

| Connector | What it does | Setup |
|---|---|---|
| **Slack** | Posts ticket events to a channel | Create a Slack app → *Incoming Webhooks* → add a webhook → paste the `hooks.slack.com` URL |
| **Microsoft Teams** | Posts an Adaptive Card per event | In the channel: ⋯ → *Workflows* → "Post to a channel when a webhook request is received" → paste the URL |
| **Zoom** | "Start Zoom" button on every ticket creates a meeting and shares the link | Zoom App Marketplace → *Server-to-Server OAuth* app with the `meeting:write` scope → paste the account ID, client ID and client secret |
| **Google Meet / Teams meetings** | "New Meet" button, and paste any Meet, Zoom or Teams link onto a ticket. It's sent to Slack and Teams too | No setup |
| **Webhook** | Signed JSON events for Zapier, n8n or your own API | Paste an https URL, then verify `X-Triago-Signature: sha256=HMAC_SHA256(secret, rawBody)` |

Events: `ticket.created`, `ticket.updated`, `ticket.commented`, `ticket.triaged`, `ticket.meeting`.

## 🏗 How it fits together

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

Every change goes through one **ticket service** ([src/lib/ticket-service.ts](src/lib/ticket-service.ts)), whether it comes from the web UI, an AI assistant over MCP or the triage agent. So every change is validated the same way, recorded in the activity log, and sent to notifications and connectors. That work runs **after** the response is sent, so slow integrations never block the user.

## 🚀 Quick start

Prerequisites: Node.js 20+ and Docker.

```bash
git clone https://github.com/Arkabrata/triago.git
cd triago
cp .env.example .env
npm install
npm run db:up        # start Postgres (port 5433)
npm run db:migrate   # create tables
npm run db:seed      # demo workspace, users, tickets and projects
npm run dev
```

Open http://localhost:3000 and sign in with **admin@triago.dev** / **triago-demo**, or create your own account (it gets its own workspace).

Before deploying, set `AUTH_SECRET` to a random value (`npx auth secret`). It also encrypts connector secrets, so keep it stable.

<details>
<summary><b>⚙️ Configuration</b> (environment variables)</summary>

<br>

All settings are environment variables. See [.env.example](.env.example).

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `AUTH_SECRET` | yes | Signs sessions and encrypts connector secrets |
| `AUTH_TRUST_HOST` | self-hosting | Set to `true` when running `npm start` outside Vercel (e.g. behind your own proxy) so Auth.js trusts the host |
| `APP_URL` | recommended | Public URL, used in links sent to Slack and Teams and in the MCP setup steps |
| `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` | optional | Turn on Sign in with GitHub |
| `ANTHROPIC_API_KEY` | optional | Server-wide key for AI triage. Workspaces can also bring their own key in Settings |
| `TRIAGO_AI_MODEL` | optional | Overrides the triage model (default `claude-opus-5-5`) |
| `EMAIL_API_KEY`, `EMAIL_FROM` | optional | Email notifications through [Resend](https://resend.com) (off in demo mode) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | optional | Browser push notifications. Generate keys with `node --input-type=module -e 'import { generateVAPIDKeys } from "web-push"; console.log(generateVAPIDKeys())'` |
| `DEMO_MODE` | optional | `true` for a public demo: blocks outbound connectors, keeps API keys out of the shared demo workspace, shows the demo login |
| `CRON_SECRET` | demo only | Protects the nightly demo reset at `/api/cron/reset` (scheduled in `vercel.json`) |

</details>

<details>
<summary><b>🔑 Sign in with GitHub</b></summary>

<br>

1. Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App** (direct link: https://github.com/settings/applications/new).
2. Fill in:
   - **Homepage URL**: your `APP_URL`, for example `http://localhost:3000`
   - **Authorization callback URL**: `<APP_URL>/api/auth/callback/github`, for example `http://localhost:3000/api/auth/callback/github`
3. Click **Register application**, then **Generate a new client secret**.
4. Put the **Client ID** in `AUTH_GITHUB_ID` and the secret in `AUTH_GITHUB_SECRET`, then restart the server. A **Continue with GitHub** button appears on the login page.

Triago links a GitHub login to an existing account only by the user's **verified** primary GitHub email. Users who sign in with GitHub for the first time get their own workspace.

</details>

<details>
<summary><b>🧰 Scripts</b></summary>

<br>

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm test` | Unit tests (report calculations) |
| `npm run db:up` | Start Postgres in Docker |
| `npm run db:migrate` | Apply Prisma migrations |
| `npm run db:seed` | Load demo data |
| `npm run db:studio` | Browse the database |

</details>

## 🧱 Tech stack

<p>
  <img src="https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/React_19-149eca?logo=react&logoColor=white" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/PostgreSQL-4169e1?logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Prisma_7-2d3748?logo=prisma&logoColor=white" alt="Prisma">
  <img src="https://img.shields.io/badge/Auth.js-7c3aed" alt="Auth.js">
  <img src="https://img.shields.io/badge/Claude_API-d97757?logo=anthropic&logoColor=white" alt="Claude API">
  <img src="https://img.shields.io/badge/MCP-6366f1" alt="Model Context Protocol">
  <img src="https://img.shields.io/badge/Vercel-000?logo=vercel&logoColor=white" alt="Vercel">
</p>

## 🗺 Roadmap

- [x] Tickets with SLAs, time tracking and attachments
- [x] Projects, Kanban, sprints and dependencies
- [x] Roles, user admin, departments, bulk upload and leave
- [x] Notifications (in-app, email, push) and reports
- [x] AI triage agent, MCP server, Slack / Teams / Zoom / webhook connectors
- [x] iOS-style UI with light and dark mode
- [ ] Business-hours SLA calendars
- [ ] Workspace invites, Google sign-in and SSO
- [ ] OAuth for the MCP server (instead of tokens)
- [ ] Email-to-ticket
- [ ] Production Dockerfile and one-click deploy

## 🤝 Contributing

Contributions are welcome! Read [CONTRIBUTING.md](CONTRIBUTING.md), pick an issue labelled `good first issue`, and open a pull request. If Triago is useful to you, a ⭐ helps others find it.

## 📄 License

[MIT](LICENSE). Third-party logos in `public/integrations/` come from [simple-icons](https://simpleicons.org) (CC0) and are trademarks of their owners. Slack, Microsoft Teams, ChatGPT and Grok appear as plain lettered tiles because their owners don't allow their logos in simple-icons.
