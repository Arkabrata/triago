# Contributing to Triago

Thanks for your interest in Triago!

## Development setup

Follow **Getting started** in the [README](README.md).

## Workflow

1. Look for an issue labelled `good first issue`, or open one to discuss your idea.
2. Fork the repo and create a branch: `feat/short-description` or `fix/short-description`.
3. Keep pull requests focused. Before you push, run:
   ```bash
   npm run lint && npm run typecheck && npm run build
   ```
4. If you change the database schema, include the migration (`npm run db:migrate -- --name <change>`).
5. Open a pull request that describes **what** changed and **why**.

## Commit messages

We use [Conventional Commits](https://www.conventionalcommits.org/), for example `feat: add kanban board` or `fix: handle empty comments`.
