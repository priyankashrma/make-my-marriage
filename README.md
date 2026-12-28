# Make My Marriage

A Next.js App Router, full-stack modular monolith for Make My Marriage.

## Requirements

- Node.js 24 LTS
- pnpm 10+
- MongoDB for database-backed features

## Setup

```sh
corepack enable
pnpm install
cp .env.example .env.local
pnpm dev
```

Open `http://localhost:3000`.

## Commands

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

## Source of Truth

Implementation must follow, in precedence order:

1. `docs/DATABASE_DESIGN.md` — approved thirteen MongoDB collections
2. `docs/API_DESIGN.md` — REST API contracts
3. `docs/SDD.md` — system architecture and implementation baseline
4. `docs/PRD.md` — product requirements

Do not add application MongoDB collections or product features that are not approved.
