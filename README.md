# Triago

**Open-source, self-hostable ticketing with AI-assisted triage.**

Triago is a lightweight help desk and issue tracker for small teams. It's simple to run on your own server, and it's built to let AI handle the tedious parts of triage: sorting new tickets, suggesting priority and spotting duplicates.

> 🚧 Early development. See the [roadmap](#roadmap) and feel free to pick up an issue.

## Features

- Email and password sign-in (Auth.js) with hashed passwords
- Workspaces with roles (admin, agent, requester)
- Tickets with per-workspace numbers, status, priority, labels and assignees
- Comments and an append-only activity log
- Status filters
- One-command Postgres via Docker Compose

## Tech stack

Next.js (App Router, Server Actions) · TypeScript · PostgreSQL · Prisma · Auth.js · Tailwind CSS · Zod

## Getting started

Prerequisites: Node.js 20+ and Docker.

```bash
git clone https://github.com/Arkabrata/triago.git
cd triago
cp .env.example .env
npm install
npm run db:up        # start Postgres
npm run db:migrate   # create tables
npm run db:seed      # demo workspace, users and tickets
npm run dev
```

Then open http://localhost:3000 and sign in with the demo account **admin@triago.dev** / **triago-demo**, or create your own account (it gets its own workspace).

Before deploying anywhere, set `AUTH_SECRET` to a random value (`npx auth secret`).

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

## Roadmap

- [x] Ticket CRUD, comments, activity log
- [x] Authentication (Auth.js, email + password)
- [ ] Workspace invites and OAuth sign-in (GitHub, Google)
- [ ] Assignment, labels and due dates in the UI
- [ ] Kanban board view
- [ ] Full-text search
- [ ] SLA timers and breach alerts
- [ ] Email-to-ticket and outgoing webhooks
- [ ] **AI triage:** auto-categorise, suggest priority, detect duplicates, draft replies
- [ ] Production Dockerfile and a one-click deploy option

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
