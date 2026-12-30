# Make My Marriage — Repository Agent Guidance

## Source of Truth

Follow these documents in this precedence order:

1. `docs/DATABASE_DESIGN.md` — approved thirteen-collection database boundary
2. `docs/API_DESIGN.md` — authoritative REST contracts
3. `docs/SDD.md` — implementation architecture and approved defaults
4. `docs/PRD.md` — product behavior and acceptance criteria

Do not invent product features, API endpoints or persistence collections.

## Architecture

- Next.js App Router modular monolith
- TypeScript strict mode throughout
- Next.js Route Handlers for versioned REST APIs
- MongoDB Atlas and Mongoose
- Zod validation at every external boundary
- Custom Argon2id authentication and MongoDB sessions
- Cloudflare R2 private storage and a separate controlled media Worker
- Resend email plus durable `email_jobs` records and protected Cron dispatch
- No Express, Auth.js, Redis, BullMQ or unnecessary microservices

## Module Boundaries

Route Handler → Zod validation → authentication/token resolution → authorization → domain service → scoped repository → Mongoose.

Keep modules focused. Use `schemas.ts`, `types.ts`, `service.ts`, `repository.ts`, `model.ts` and small public exports only where needed. Do not introduce generic CRUD frameworks or speculative abstractions.

## Folder and Naming Rules

- Application code belongs under `src/`
- Shared UI primitives belong under `src/components/ui/`
- Feature components belong near their feature route or module
- Route handlers belong under `src/app/api/`
- Domain code belongs under `src/modules/<domain>/`
- Shared infrastructure belongs under `src/lib/`
- Use `@/*` imports
- Use descriptive kebab-case filenames and PascalCase React components

## TypeScript

- Strict TypeScript is required
- Do not disable type checking or use `any`
- Validate untrusted input with Zod
- Infer DTO types from Zod schemas where practical
- Reject unknown mutation fields
- Never mass-assign server-owned fields

## REST API Rules

- Canonical organizer and public API namespace: `/api/v1`
- Internal Cron namespace: `/api/internal/cron/*`
- Provider webhook namespace: `/api/webhooks/*`
- Use the documented success and error envelopes
- Use `202` for accepted asynchronous work, never as proof that work succeeded
- Use paginated cursor queries for unbounded collections
- Add contract tests alongside route and schema changes
- Preserve the API Design Document routes and response conventions

## Database and Tenant Isolation

The application has exactly thirteen MongoDB application collections:

1. `users`
2. `sessions`
3. `password_reset_tokens`
4. `weddings`
5. `wedddings_memberships`
6. `wedding_member_invitations`
7. `events`
8. `tasks`
9. `vendors`
10. `guests`
11. `expenses`
12. `photos`
13. `email_jobs`

Do not create, pluralize or rename collections. `wedddings_memberships` is deliberately misspelled and must keep that exact collection name.

Every organizer query must include a trusted `weddingId` resolved from the session and active membership. Never trust a client-provided wedding ID. Verify every event, vendor, assignee, photo or guest reference against the same tenant.

## Security

- Never log passwords, password hashes, session cookies, reset URLs, guest links, R2 credentials or presigned URLs
- Store hashes for sessions and never return secrets in DTOs
- Use secure, HTTP-only session cookies and CSRF protection for organizer mutations
- Guest links must be purpose-scoped, high entropy and revocable
- Private R2 objects require controlled Worker/media authorization
- Validate file MIME and signatures server-side
- Do not leak another wedding's existence or resource details
- Use rate limits and fail closed when provider secrets are missing

## UI

- Use Tailwind and reusable components
- Preserve warm ivory, forest green and Manrope-inspired premium styling
- Build mobile-first, accessible markup
- Use semantic labels and keyboard-accessible controls
- Do not implement the complete product UI in the scaffold
- Add shadcn/ui components incrementally only when a real reusable need exists

## Testing and Validation

Run focused checks during development:

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Add unit tests for pure services and Zod logic, integration tests for MongoDB and tenancy, and Playwright tests for real user journeys. Never treat a mock provider response as proof of deployed behavior.

## Change Discipline

- Keep changes focused and reviewable
- Preserve existing work
- Do not edit source-of-truth documents casually
- Update Zod, API route, Mongoose model, tests and documentation together
- Update `docs/PROJECT_STATUS.md` in the same change whenever a feature or meaningful project capability is built. Record what works, any sample or unfinished behavior, and relevant validation; add the commit reference when available. Do not mark mock previews or planned work as delivered.
- Ask for approval before adding a collection or a major product surface
- Do not create empty placeholder modules or dummy business endpoints

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
