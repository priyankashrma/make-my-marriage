# MAKE MY MARRIAGE
## System Design Document — V1

**Document version:** 1.0 · **Prepared:** 23 December 2026  
**Status:** Implementation-ready baseline; selected low-level defaults are marked *Proposed*  
**Architecture:** TypeScript modular monolith · **Release:** Public Indian-wedding planning SaaS  
**Source of truth:** Approved V1 PRD (revision 1.2) plus the subsequent architecture and flow decisions through 23 December 2026. Where these differ, the later explicit decisions prevail.

> **Design intent:** Build one dependable shared wedding workspace for couples and family organizers, with private guest links, reliable bulk invitations and photos, and a deliberately small operational footprint. This is a system design, not a claim that code or infrastructure is already deployed.

---

# 1. Executive Summary

Make My Marriage V1 is a responsive SaaS application for planning one Indian wedding per organizer account. Multiple Admins and Managers collaborate on events, tasks, agreed-cost expenses, saved vendors, guest invitations, RSVPs, a published wedding website and private photo galleries. Guests never register; they use scoped, secure links. The platform targets **10–50 weddings** at launch with **up to 1,000 total invited people per wedding, including companions**, and **10 GB photo storage per wedding**.

The primary deployment is **one Next.js application running Node.js on Vercel**, written entirely in **TypeScript**. Domain services and Next.js Route Handlers provide explicit versioned REST APIs; **no Express and no Auth.js**. Data is in **MongoDB Atlas with Mongoose**; every wedding-owned record is tenant-scoped. Validation uses **Zod**. Login uses a custom Argon2id password/session implementation with secure MongoDB-backed sessions. **No user email verification** is introduced in V1. Photos are stored privately in **Cloudflare R2**, uploaded directly via presigned requests and served through a **Cloudflare Worker/CDN** with short-lived media authorization. **Resend** sends invitations and manual reminders, backed by durable MongoDB email jobs dispatched in small batches by **Vercel Cron**. Observability begins with structured application logs and basic provider/queue health reporting.

## 1.1 Confirmed constraints

| Topic | Baseline |
|---|---|
| Users and roles | One account can belong to at most one wedding; multiple equal-privilege Admins; Managers have all planning rights but no organizer administration. Admins cannot demote/remove other Admins. |
| RSVP | One invitation record per primary guest; +N companions; RSVP for the entire wedding; guest can change response until cutoff. |
| Cutoff | Guest invitation links expire **7 calendar days before the first active wedding event**; guest private invitation access and RSVP edits close, while organizer edits remain allowed. Manager invitation expires **7 days after send**. |
| Private links | Unique invitation link per guest record. One shared wedding-wide gallery-view link and a **separate** wedding-wide upload link/QR; no automatic expiry for these two gallery links; revocable. |
| Website | `/w/[slug]` public only after manual Publish; 2–3 fixed themes; later saved public edits reflected automatically. |
| Photos | JPEG/PNG/WebP, maximum 15 MB per image, no transformations/thumbnails/approval gate; organizers can delete; 10 GB per wedding; retain 2 years after last event, advance deletion notice. |
| Expense semantics | Amount means *agreed cost of service*, not installments, payments made or budget. |
| Tasks | Exactly one assignee or unassigned; status To Do/In Progress/Completed; priority Low/Medium/High (default Medium). |
| Operations | Basic logs, centralized quotas and rate limits; no Redis, RabbitMQ, BullMQ, separate application service, realtime transport or native apps. |

## 1.2 Design principles

1. **Wedding is the tenant:** resolve ownership on the server for every read/write; a record ID alone never grants access.
2. **Keep interfaces small:** distinct organizer, public-website, invitation, gallery and upload routes inside one application.
3. **Least privilege:** guest tokens grant precisely the intended guest action; image storage never becomes a public listing.
4. **Fail safely:** transient email/media/provider failures must not create false success or duplicate records.
5. **Performance by bounded work:** pagination, batch operations, queue leases and explicit object quotas; do not load 1,000 records on each page.
6. **No surprise expansion:** no live collaboration, guest accounts, email verification, photo processing, payment ledger or automatic RSVP campaigns.

# 2. Scope, Capacity and Non-Goals

| Dimension | Design target or limit | Notes |
|---|---|---|
| Initial tenants | 10–50 weddings | Shared collections and one application deployment. |
| Total invitees | <= 1,000 **people** per wedding | Sum of `1 + companionsAllowed`, not number of guest records. Enforced atomically. |
| Maximum guest records | <= 1,000 | Usually fewer because companion slots count toward capacity. |
| Guest operations | Search, filter, CSV import, bulk send, RSVP | Page size default 50; maximum 100. |
| Photo quota | 10 GiB/wedding (*Proposed unit interpretation*) | Count stored bytes plus outstanding upload reservations. |
| Image size | <= 15 MB/file | Decide MB vs MiB in configuration; application must apply one consistent definition. |
| Email batch | About 20 recipients/API batch | Process multiple batches per Cron invocation if within budget. |
| Consistency | Refresh/revisit for cross-user changes | Optimistic concurrency guards destructive overwrites; no WebSockets. |
| Retention | Photos for 2 years after final event | Notice before deletion; do not use MongoDB TTL to delete R2 objects. |

**V1 excludes:** professional planner multi-wedding accounts, guest/vendor accounts, budgeting, partial payments, payment gateway, accommodation/travel, individual companion profiles, real-time editing, in-app notifications, automated WhatsApp, image resizing, face recognition, native streaming, complex analytics and native mobile apps. Do not add these implicitly when implementing a related endpoint.

# 3. System Context and Component Architecture

```mermaid
flowchart TB
  O[Organizer browser] --> V[Next.js on Vercel]
  G[Guest browser] --> V
  V --> M[(MongoDB Atlas / Mongoose)]
  V --> P[Google Places API]
  V --> R[Resend API]
  V --> S[Cloudflare R2 S3-compatible API]
  G -->|presigned PUT| S
  O -->|presigned PUT| S
  O -->|signed media request| W[Cloudflare Worker]
  G -->|signed media request| W
  W --> S
  C[Vercel Cron] -->|protected GET| V
  R -->|verified webhook| V
```

**Application hosting:** Vercel hosts the Next.js App Router project, server-rendered public pages and Node.js Route Handlers. **Data:** managed MongoDB Atlas cluster in a geographically suitable AWS region, preferably Mumbai. **Photo origin:** private R2 bucket accessed by presigned upload calls and a Worker with R2 binding. **Email:** Resend verified platform sending domain; no user email verification. **Scheduler:** Vercel Cron invokes protected internal handlers; all durable job state remains in MongoDB. **Provider discovery:** server-side proxy to Google Places with a restricted key and field masks.

## 3.1 Recommended modular code layout

```text
src/
  app/
    (marketing)/
    (auth)/login/  (auth)/register/
    app/                 # authenticated organizer UI
    w/[slug]/             # published wedding website
    invite/[token]/       # guest invitation + RSVP
    gallery/[token]/      # private read-only gallery
    upload/[token]/       # private photo upload
    api/v1/               # public versioned REST handlers
    api/internal/cron/    # CRON_SECRET protected handlers
    api/webhooks/resend/  # provider signature verification
  modules/
    auth/ weddings/ organizers/ events/ tasks/ expenses/
    vendors/ guests/ invitations/ websites/ albums/ photos/ email/
    # each: model.ts, schemas.ts, repository.ts, service.ts, types.ts
  lib/
    mongodb.ts  auth-context.ts  tenant-context.ts
    api-response.ts  errors.ts  rate-limit.ts
    token-signing.ts  r2.ts  resend.ts  logger.ts  config.ts
  components/             # shared UI primitives
  tests/                  # domain, integration, e2e, isolation
cloudflare/
  media-worker/           # isolated TypeScript Worker, R2 binding
```

**Dependency rule:** Route Handler -> Zod validation -> authentication/token resolution -> authorization -> domain service -> scoped repository -> Mongoose. Cross-module operations call domain services, not each other's routes. Server Components may call service functions directly where an extra internal HTTP hop adds no value; published REST contracts remain available to client interactions and external integration tests.

# 4. Application Surfaces and Access Matrix

| URL surface | Access | Permitted information/actions |
|---|---|---|
| `/`, `/login`, `/register`, `/forgot-password` | Public | Marketing, organizer registration/login/recovery. |
| `/app/*` | Valid organizer session | Wedding dashboard and all planning features. Role checks on organizer administration only. |
| `/w/[slug]` | Public **after publication** | Approved public couple/event/venue/theme/livestream fields only. No guests, expenses or private tokens. |
| `/invite/[token]` | Valid guest-invitation bearer token | Read only that invitee's invitation; RSVP read/write only until cutoff. |
| `/gallery/[token]` | Valid wedding-wide VIEW token | Browse permitted wedding/album photos and obtain short-lived media grants. |
| `/upload/[token]` | Valid wedding-wide UPLOAD token | List album options and upload photos for that wedding; no gallery-read permission. |
| `/api/v1/*` | Per endpoint | Organizer session, guest token or public read. |
| `/api/internal/cron/*` | Server secret | Email/maintenance dispatch only. |
| `/api/webhooks/resend` | Verified Resend signature | Delivery event handling; no user actions. |

**Critical distinction:** URL secrecy alone is not an access-control implementation. Guest tokens must be high entropy, stored/derived securely, revocable and purpose-scoped. Every related API call checks the token. Caches/robots/sitemaps must exclude `/invite`, `/gallery` and `/upload`. Use `Referrer-Policy: no-referrer`, `Cache-Control: no-store` on token pages, privacy-safe analytics and redacted access logs. A public wedding livestream embedded under `/w` is intentionally public subject to YouTube privacy settings.

# 5. Identity, Sessions and Authorization

## 5.1 Custom organizer authentication

**Stack:** Next.js Node runtime, Zod, Argon2id, `crypto.randomBytes`, MongoDB/Mongoose sessions, HTTP-only cookies. No Express, Auth.js or email-verification flow.

1. Registration validates name/email/password; normalizes email; hashes password with Argon2id; creates User. New registrants may create a wedding immediately. A Manager joins only by a valid emailed organizer invitation.
2. Login verifies password with constant-time-safe library behavior; throttles guesses; creates a random >=256-bit opaque session credential. Persist **hash of session token**, user ID, issued/expiry timestamps and optional revocation metadata; send only raw credential in cookie.
3. Cookie: `__Host-mmm_session`, `Secure`, `HttpOnly`, `Path=/`, `SameSite=Lax`, never a Domain attribute; on production HTTPS only. Recommended maximum age 30 days. All mutations validate Origin/CSRF protection in addition to SameSite and authorization.
4. At each protected request, resolve User from session, verify active membership and current role from MongoDB (do not trust a stale role encoded in a cookie), and return `OrganizerContext { userId, weddingId, role }`.
5. Logout revokes the server session and clears the cookie; password reset revokes existing sessions. Manager removal revokes sessions and membership immediately.
6. Password reset generates a **short-lived single-use** secret sent by Resend and stored only as a hash. This is *not* an account email-verification feature.

**No email verification risk:** a user can register with an address they do not control. In particular, a Manager invite must not simply attach to an existing unverified account because its email matches. *Proposed mitigation:* accepting a Manager invite requires possession of the invite token **and** confirmation/control of the targeted account through that email-bound flow; if the email was previously registered outside a wedding, let the valid invite recipient securely set a new password while invalidating old sessions. Never grant membership based on address equality alone. Account recovery and account-claim behavior should receive focused security tests.

## 5.2 Organizer roles and invariants

| Operation | Admin | Manager |
|---|---|---|
| Manage events, tasks, expenses, guests, vendors, website, photos | Yes | Yes |
| Invite/resend/revoke Manager invitations | Yes | No |
| Promote an active Manager to Admin | Yes | No |
| Remove an active Manager | Yes | No |
| Demote or remove any Admin (including by indirect endpoint) | **No** | No |
| Create/join second wedding while already a member | No | No |

All Admins are equal; the creator has no founder privilege. No ownership-transfer or Admin-demotion/removal endpoint exists in V1. A wedding must retain at least one Admin; prohibiting Admin removal/demotion ensures the invariant in normal API flows. A removed Manager's outstanding assignments become Unassigned; their historical creation metadata may remain. A former Manager can join a different wedding after removal, but never simultaneously.

## 5.3 Invitation token policy

- **Organizer invite:** emailed, purpose `JOIN_MANAGER`, intended-email bound, single-use, expires 7 days after issue. Resending issues a new token and revokes the old one.
- **Guest invite:** unique per invitation record, purpose `RSVP`, revocable; guest invitation link becomes unavailable **7 calendar days before the earliest active wedding event**, so both private invitation access and RSVP submissions close; organizers may still update attendance. New invitations after cutoff do not reopen it.
- **Gallery and upload:** separate wedding-wide bearer links with `VIEW_GALLERY` and `UPLOAD_PHOTOS` scopes. No automatic expiry; revocation increments token version/rotates secret.
- **Photo grant and R2 upload URL:** short-lived technical authorizations (e.g. five minutes for download grant, ten minutes for upload); expiry does **not** shorten gallery-link lifetime.
- **Token implementation (proposed):** signed HMAC tokens containing resource ID, scope and link-version, with secret rotation via key ID. They are unforgeable without the server secret and reproducible for resends; no plaintext persistent token is required. Revoke by incrementing version in the owning record. Token verifiers must also consult current record state.

## 5.4 RSVP cutoff semantics (*proposed precise rule*)

Take the earliest **active** event date in the wedding's IANA time zone; if no active events exist, use the wedding's primary date. Cutoff is **00:00 local time on the calendar day seven days before that event**. The last valid guest update is before that instant. Once guest-invitation access has closed, it should not automatically reopen merely because the schedule is pushed forward; only organizers may adjust attendance. Record a closed-at marker to enforce this monotonic rule. Event rescheduling requires recalculation before closure. This detail is a technical default subject to acceptance testing; it avoids surprising reopening after a strict cutoff.

# 6. MongoDB Data Model and Mongoose Schemas

All models are TypeScript-typed, validated at the API boundary with Zod and enforced with Mongoose/indexes. Timestamp conventions: UTC instants for creation, email and sessions; explicit `YYYY-MM-DD` plus optional `HH:mm` and `timeZone` for locally displayed ceremonies. Currency: store INR in **integer paise**; never use floating-point rupee arithmetic.

## 6.1 Core collections

| Collection | Important fields | Constraints / relationships |
|---|---|---|
| `users` | `_id`, `name`, `emailNormalized`, `passwordHash`, `weddingId?`, `role?: ADMIN/MANAGER`, `status`, timestamps | Unique normalized email. At most one current `weddingId` per User. Role lookup checked against current data. |
| `sessions` | `tokenHash`, `userId`, `createdAt`, `expiresAt`, `revokedAt?` | Unique token hash; TTL on `expiresAt` as cleanup only; app checks expiry itself. |
| `passwordResetTokens` | `tokenHash`, `userId`, `expiresAt`, `usedAt?` | Short lifetime, single-use, TTL cleanup. |
| `weddings` | `_id`, `coupleNames`, `title`, `mainWeddingDate`, `timeZone`, `city`, `slug`, `theme`, `websiteStatus`, `publishedAt`, `invitedCapacity`, `storageUsedBytes`, `storageReservedBytes`, `storageQuotaBytes`, `rsvpClosedAt?` | Tenant root; unique slug; capacity <= 1000; storage cap 10 GiB. Publish explicit. |
| `weddingSlugAliases` | `oldSlug`, `weddingId`, `createdAt` | Unique oldSlug; redirect publicly only if wedding remains published. Avoid redirect collisions. |
| `organizerInvites` | `weddingId`, `emailNormalized`, `invitedBy`, `tokenVersion`, `expiresAt`, `status`, `sentAt`, `acceptedAt?` | Single-use; 7 days from send; Manager role on acceptance. |
| `events` | `weddingId`, `name`, `dateLocal`, `startTimeLocal?`, `venueName?`, `address?`, `city?`, `country`, `latitude?`, `longitude?`, `placeId?`, `description?`, `dressCode?`, `status`, `archivedAt?`, `__v` | Active/archived; dates ordered by local time; coordinates ranges valid. No hard delete in normal UI. |
| `tasks` | `weddingId`, `eventId?`, `title`, `notes?`, `assigneeUserId?`, `dueAt?`, `status`, `priority`, `__v` | Single assignee or null, `Medium` default; event and assignee must match tenant. |
| `expenses` | `weddingId`, `eventId?`, `vendorId?`, `title`, `category`, `agreedCostPaise`, `notes?`, `__v` | Positive integer; totals are agreed costs only. Optional associations must match tenant. |
| `vendors` | `weddingId`, `name`, `category`, `phone?`, `email?`, `address?`, `placeId?`, `eventIds[]?`, `notes?`, `__v` | Wedding-owned saved records; no vendor login; external Places fields subject to licensing restrictions. |
| `guestInvitations` | `weddingId`, `name`, `emailNormalized`, `companionsAllowed`, `rsvpStatus`, `attendeeCount`, `invitationTokenVersion`, `emailStatus`, `createdAt`, `__v` | Unique active email within wedding; `1+N` counts against capacity; accepted 1..1+N; declined 0. |
| `albums` | `weddingId`, `eventId?`, `name`, `sortOrder`, `archivedAt?` | Event-wise grouping; default All Photos is a view, not a duplicate copy. |
| `photos` | `weddingId`, `albumId?`, `objectKey`, `mimeType`, `sizeBytes`, `originalFilename?`, `uploadedByType`, `status`, `createdAt`, `deletedAt?`, `objectVersion?` | Unique object key; object in private R2; available after verified completion, no approval. |
| `uploadIntents` | `weddingId`, `albumId?`, `objectKey`, `reservedBytes`, `expiresAt`, `status`, `idempotencyKey`, `photoId?` | Per-photo quota reservation; release on finalize/failure/expiry. |
| `weddingAccessLinks` | `weddingId`, `scope`, `version`, `revokedAt?`, `createdAt` | At most one active VIEW and one UPLOAD link per wedding; rotate/revoke. |
| `emailCampaigns` | `weddingId`, `type`, `requestedBy`, `recipientCount`, `idempotencyKey`, `status`, `createdAt` | One manual sending action per campaign; counts/summary. |
| `emailJobs` | `weddingId`, `campaignId?`, `recipientKind`, `recipientId`, `type`, `payloadSnapshot`, `status`, `attempts`, `leaseOwner?`, `leaseUntil?`, `nextAttemptAt`, `providerMessageId?`, `batchKey?`, `lastError?` | Unique logical send; durable pending claims/retries; no raw guest token in logs. |
| `emailEvents` | `providerEventId`, `emailJobId?`, `type`, `occurredAt` | Deduplicate webhook events and update delivery/bounce state. |
| `rateLimitCounters` | `keyHash`, `windowStart`, `count`, `expiresAt` | Atomic fixed-window counters, TTL cleanup; never use raw email/token as key. |

**Provider/storage metadata:** credentials are environment secrets, never MongoDB fields. Save Google `placeId` and independently entered wedding data, but avoid unrestricted long-term storage of Places-sourced content.

## 6.2 Index plan

| Collection | Index | Purpose |
|---|---|---|
| `users` | `{ emailNormalized: 1 }` unique | Login, account uniqueness. |
| `sessions` | `{ tokenHash: 1 }` unique; `{ expiresAt: 1 }` TTL | Session lookup and cleanup. |
| `weddings` | `{ slug: 1 }` unique | Public wedding routing. |
| `weddingSlugAliases` | `{ oldSlug: 1 }` unique | Collision-free redirects. |
| `events` | `{ weddingId: 1, status: 1, dateLocal: 1 }` | Active schedule and RSVP cutoff. |
| `tasks` | `{ weddingId: 1, status: 1, priority: 1 }`; `{ weddingId: 1, assigneeUserId: 1, dueAt: 1 }` | Dashboard, My Tasks, filters. |
| `expenses` | `{ weddingId: 1, eventId: 1 }`; `{ weddingId: 1, vendorId: 1 }` | Category/event/vendor totals. |
| `vendors` | `{ weddingId: 1, name: 1 }` | Saved vendor list. |
| `guestInvitations` | `{ weddingId: 1, emailNormalized: 1 }` unique for active records; `{ weddingId: 1, rsvpStatus: 1 }` | CSV dedupe, RSVP counts. |
| `photos` | `{ weddingId: 1, albumId: 1, createdAt: -1 }`; `{ objectKey: 1 }` unique | Gallery pagination and object ownership. |
| `uploadIntents` | `{ weddingId: 1, status: 1, expiresAt: 1 }`; `{ weddingId: 1, idempotencyKey: 1 }` unique | Cleanup and safe retries. |
| `emailJobs` | `{ status: 1, nextAttemptAt: 1, leaseUntil: 1 }`; `{ campaignId: 1, recipientId: 1, type: 1 }` unique when applicable | Dispatcher and deduplication. |
| `emailEvents` | `{ providerEventId: 1 }` unique | Webhook idempotency. |
| `rateLimitCounters` | `{ keyHash: 1, windowStart: 1 }` unique; `{ expiresAt: 1 }` TTL | Distributed fixed windows. |

Use Mongoose `optimisticConcurrency` for save-based updates and explicitly include expected `__v` in conditional `findOneAndUpdate` queries where that API is used. Every write to a referenced event/vendor/assignee must confirm same-wedding ownership. MongoDB TTL is asynchronous cleanup, not authorization or exact deadline enforcement. Validate supported cluster transaction capability before relying on multi-document transactions.

## 6.3 Atomic operations and invariants

**Create wedding:** transaction creates wedding and assigns registrant `weddingId`/Admin role, conditional on the user still lacking a wedding. Unique slug with collision-safe suffix. Repeated requests must return the original wedding or conflict, not create another.

**Promote Manager:** Admin-authenticated conditional role update for an active Manager in the same wedding; disallow any Admin-demotion/removal path.

**Remove Manager:** transaction/controlled sequence removes membership, revokes sessions and sets assigned tasks' assignee to null; on partial failure, a recoverable reconciliation path must finish unassignment. Do not delete task contents.

**Guest capacity:** `invitedCapacity = Σ(1 + companionsAllowed)` for all active invitations. Reserve capacity atomically on guest creation/import; increasing +N requires remaining capacity. Deleted guest releases capacity. On a conflicting bulk import, revalidate at commit; do not import beyond 1,000.

**Photo quota:** `storageUsedBytes + storageReservedBytes + newReservation <= 10 GiB`. Atomic reserve before presigning; move reservation to used only after R2 object validation and photo commit; release abandoned reservations with a maintenance job. Do not infer physical bytes solely from frontend reports.

**Version conflicts:** client supplies `version`/If-Match; update requires matching `__v`; return 409 if stale. Use this for events, tasks, expenses and mutable guest metadata; never overwrite blindly.

# 7. REST API Conventions and Contracts

All REST endpoints are implemented in Next.js Route Handlers under `/api/v1` unless explicitly marked internal. `Content-Type: application/json` for JSON endpoints; file uploads use direct presigned URLs, not multipart through Vercel. JSON schemas are defined in Zod with TypeScript types inferred from them. OpenAPI definitions should be generated or checked against those schemas in CI.

## 7.1 Common response contract

```json
// Success — HTTP 200, 201, or 202
{ "data": { "id": "..." }, "meta": { "requestId": "req_..." } }

// Error — appropriate HTTP status
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the highlighted fields.",
    "details": [{ "field": "email", "issue": "Invalid email" }]
  },
  "meta": { "requestId": "req_..." }
}
```

| HTTP status | When used |
|---|---|
| 200 / 201 / 202 | Read/update success; created; queued asynchronous work. |
| 400 / 422 | Malformed request / schema or business-rule validation failure. |
| 401 | No valid organizer session or guest bearer credential. |
| 403 | Valid identity but insufficient permissions, RSVP closed, revoked authorization. |
| 404 | Resource absent **or** belongs to another wedding (avoid disclosure). |
| 409 | Version conflict, duplicate, quota contention or incompatible state. |
| 413 / 415 | Photo size exceeds limit / unsupported media type. |
| 429 | Rate/quota policy throttling; include Retry-After where appropriate. |
| 502 / 503 | Dependency failure / retryable service unavailable. |

**Pagination:** `?limit=50&cursor=<opaque>` for guests, tasks, expenses, vendors and photos; default 50, maximum 100. Cursor includes sort key and stable `_id`, signed/validated or opaque and scoped to filters. Return `{ data: [...], meta: { nextCursor, hasMore, requestId } }`. Never fetch all guests/photos for a standard list view. Search guest names/email via normalized fields with indexed-prefix or bounded text search; prevent unindexed unrestricted regex queries.

**Idempotency:** Require `Idempotency-Key` for wedding creation, imports, bulk campaigns, and upload initialization; persist key + actor + route + payload hash + final result. Reject reuse with a different payload. `PUT` RSVP replaces one existing response, never inserts a second invitation.

## 7.2 Organizer authentication and account API

| Method | Endpoint | Access | Contract / response |
|---|---|---|---|
| POST | `/auth/register` | Public throttled | `{name,email,password}` -> 201 user; no verification email. |
| POST | `/auth/login` | Public throttled | `{email,password}` -> 200; sets secure session cookie. |
| POST | `/auth/logout` | Organizer | Revoke session, clear cookie -> 204. |
| GET | `/auth/me` | Organizer | Current user, role, wedding summary or onboarding-needed state. |
| POST | `/auth/forgot-password` | Public throttled | `{email}` -> generic 202 response independent of account existence. |
| POST | `/auth/reset-password` | Reset token | `{token,newPassword}` -> revoke outstanding sessions -> 204. |

**Example validation:** name 1–120 chars; normalized email validated; password minimum 12 chars (*Proposed*), maximum reasonable bound and breached/common-password controls where feasible. Limit request body sizes and hide account enumeration.

## 7.3 Wedding, organizers and events API

| Method | Endpoint | Access | Contract / response |
|---|---|---|---|
| POST | `/weddings` | Logged-in without wedding | Couple names, primary date, city -> creates wedding and Admin membership. |
| GET | `/wedding` | Organizer | Wedding profile, counts, theme/publication state, quota. |
| PATCH | `/wedding` | Organizer | Edit title/couple/date/city/time zone with expected version. |
| GET | `/dashboard` | Organizer | Aggregated events/tasks/expenses/RSVP summary. |
| GET | `/organizers` | Organizer | Active users and pending invites (safe fields only). |
| POST | `/organizer-invitations` | Admin | `{name?,email}` -> pending emailed invitation job. |
| POST | `/organizer-invitations/:id/resend` | Admin | Rotate 7-day token, create new email job. |
| DELETE | `/organizer-invitations/:id` | Admin | Revoke pending invite. |
| POST | `/organizer-invitations/accept` | Invitee with token | Accept with email-bound registration/login flow. |
| PATCH | `/organizers/:id/role` | Admin | Only `{role:"ADMIN"}` for a Manager; reject any Admin demotion. |
| DELETE | `/organizers/:id` | Admin | Remove **Manager only**, revoke sessions and unassign tasks. |
| GET / POST | `/events` | Organizer | Paginated/list active or archived; create with `name,dateLocal`; details optional. |
| GET / PATCH | `/events/:id` | Organizer | Tenant-scoped read/update; expected version. |
| POST | `/events/:id/archive` | Organizer | Archive, preserve linked data and hide publicly. |
| POST | `/events/:id/restore` | Organizer | Restore and recalculate upcoming schedule/website visibility. |

The `GET /events` endpoint supports `status=ACTIVE|ARCHIVED`, date ordering, and optional published-only projection in the public website service. Location fields may include latitude/longitude in valid bounds (`-90..90`, `-180..180`), independent for each event.

## 7.4 Tasks, expenses and vendors API

| Method | Endpoint | Access | Contract / response |
|---|---|---|---|
| GET / POST | `/tasks` | Organizer | Filters by event, status, priority, assignee; create default Medium, optional event/due date. |
| GET / PATCH / DELETE | `/tasks/:id` | Organizer | Scoped read/update/delete; version on mutation. |
| GET / POST | `/expenses` | Organizer | List/create agreed-cost records; positive integer `agreedCostPaise`. |
| GET / PATCH / DELETE | `/expenses/:id` | Organizer | Scoped read/update/delete with version. |
| GET | `/expenses/summary` | Organizer | Total and groups by category/event/vendor. |
| GET / POST | `/vendors` | Organizer | Saved vendors list/manual create. |
| GET / PATCH / DELETE | `/vendors/:id` | Organizer | Scoped read/update/delete; handle linked expenses safely. |
| GET | `/vendors/discover?category=&lat=&lng=&radius=` | Organizer, throttled | Proxy Google Places; return supported fields with attribution, bounded radius/field mask. |

**Task example** (`POST /tasks`):

```json
{
  "title": "Confirm caterer menu",
  "eventId": "event_id_or_null",
  "assigneeUserId": "user_id_or_null",
  "priority": "MEDIUM",
  "status": "TODO",
  "dueAt": "2027-02-01T12:00:00.000Z"
}
```

**Expense rule:** response labels use “Agreed cost”; do not display “Amount paid” or create a payment-history endpoint. Deleting a vendor should unlink or block dependent references; *Proposed default:* soft-delete saved vendors and retain expense labels/snapshots to preserve financial meaning.

## 7.5 Guests, CSV import, invitations and RSVP API

| Method | Endpoint | Access | Contract / response |
|---|---|---|---|
| GET / POST | `/guests` | Organizer | Paginated guest records; create `{name,email,companionsAllowed}` with capacity check. |
| GET / PATCH / DELETE | `/guests/:id` | Organizer | Tenant-scoped detail/edit/remove; capacity adjustment on +N change. |
| GET | `/guests/summary` | Organizer | Guest record count, invited capacity, confirmed people, pending/declined. |
| POST | `/guests/import/preview` | Organizer | Parse CSV, validate rows/duplicates/capacity; return preview token/hash, no writes. |
| POST | `/guests/import` | Organizer | Confirm preview + selected valid row indices, skip invalid rows; atomic capacity rule. |
| POST | `/guest-invitations/send` | Organizer | `{guestIds:[...],idempotencyKey}` -> email campaign queued (202). |
| POST | `/guest-invitations/remind` | Organizer | Selected eligible pending records; explicit manual campaign. |
| GET | `/invitations/:token` | Guest bearer before cutoff | Own invitation + allowed capacity; after cutoff show an expired page without private invitation details. |
| PUT | `/invitations/:token/rsvp` | Guest bearer until cutoff | `{status:"ACCEPTED"|"DECLINED",attendeeCount}` -> updated single response. |
| PATCH | `/guests/:id/rsvp` | Organizer | Manual RSVP update including after cutoff. |
| POST | `/guests/:id/invitation-link/rotate` | Organizer | Revoke previous link, return new scoped invitation link. |

**Example RSVP** (`PUT /invitations/{token}/rsvp`):

```json
{ "status": "ACCEPTED", "attendeeCount": 3 }
```

Response: `200 {"data":{"status":"ACCEPTED","attendeeCount":3,"editableUntil":"..."},"meta":{...}}`. Reject attendee count above `1+companionsAllowed`, acceptance with fewer than one, decline with nonzero, unauthorized/expired/revoked tokens or a closed wedding RSVP. On and after cutoff, both guest GET and PUT fail with a link-expired response; only the public wedding website remains available. After guest cutoff, organizer PATCH still works.

**CSV contract:** required columns `name,email,additionalGuests`; validate encoding/header/row limits, email syntax, nonnegative integer companions, normalized duplicate addresses within CSV **and** current wedding. Unresolved duplicates are excluded and flagged for organizer correction. Preview reports valid, invalid, duplicate and capacity effects. Confirm imports only selected valid rows, skips bad rows, and revalidates against concurrent edits. Imported guests start `NOT_SENT` and are never automatically emailed.

## 7.6 Website, photos and public-access API

| Method | Endpoint | Access | Contract / response |
|---|---|---|---|
| GET | `/public/weddings/:slug` | Public only if published | Allowlisted public profile/events/theme/livestream. No private data. |
| PATCH | `/wedding/website` | Organizer | Select theme, metadata, YouTube link, editable slug (unique). |
| POST | `/wedding/website/publish` | Organizer | Validate minimum public info, mark PUBLISHED. |
| POST | `/wedding/website/unpublish` | Organizer | Remove public access. |
| GET | `/gallery/:token/albums` | Gallery VIEW token | Album summary for this wedding. |
| GET | `/gallery/:token/photos` | Gallery VIEW token | Paginated READY photos, filtered by album. |
| POST | `/gallery/:token/media-grants` | Gallery VIEW token | Create scoped short-lived photo delivery URLs for requested, authorized photo IDs. |
| GET | `/photos` | Organizer | Wedding photos with pagination. |
| DELETE | `/photos/:id` | Organizer | Hide access immediately; queue/delete R2 object. |
| POST | `/photos/upload-intents` | Organizer session OR UPLOAD token | Validate files, reserve bytes, return presigned PUT URL per file. |
| POST | `/photos/upload-intents/:id/complete` | Same initiating access | HEAD + validate stored object, commit READY photo/bytes. |
| POST | `/wedding/gallery-link/rotate` | Organizer | Rotate shared VIEW version; old link invalid. |
| POST | `/wedding/upload-link/rotate` | Organizer | Rotate shared UPLOAD version; old QR/link invalid. |
| GET | `/wedding/media-links` | Organizer | Reconstruct/copy current wedding-wide view/upload URLs and QR payloads. |

**Route correspondence:** guest pages are `/gallery/[token]` and `/upload/[token]`; public or organizer REST routes do not need to expose the raw token outside the bearer context. All user-facing invitation URLs are separate from photo links. QR images encode the current upload link and can be downloaded; printed QR codes stop working if the link is manually rotated.

## 7.7 Internal/provider endpoints

| Method | Endpoint | Authentication | Purpose |
|---|---|---|---|
| GET | `/api/internal/cron/dispatch-emails` | Vercel `Authorization: Bearer CRON_SECRET` | Claim/process bounded pending jobs. |
| GET | `/api/internal/cron/daily-maintenance` | Same secret | Expired upload reservations, deletion notices, retention cleanup, reconciliation. |
| POST | `/api/webhooks/resend` | Verified Resend signature over raw body | Idempotently process delivered/bounced/complained events. |

Never expose these under an unguarded public route. Use a timing-safe comparison for secrets when feasible and reject missing headers. Webhooks validate freshness and event IDs; never assume inbound JSON is trusted simply because it resembles a provider payload.

# 8. Critical End-to-End Workflows

## 8.1 Create wedding and join as Manager

1. Register/log in -> session; if user has no wedding, show Create Wedding.
2. `POST /weddings` atomically creates tenant and assigns Admin membership; suggested event templates are optional and skippable; site remains unpublished.
3. Admin `POST /organizer-invitations` generates 7-day invite and queues Resend email.
4. Invitee opens link, completes registration/login tied to the invited address with secure ownership handling, accepts once; active Manager membership created.
5. Admin may promote Manager to Admin. Neither Admin can demote/remove any Admin. Manager removal retains records and unassigns tasks.

## 8.2 Public website and RSVP

1. Organizer chooses Classic/Royal/Modern theme, edits slug, previews, clicks Publish.
2. `/w/[slug]` returns only allowlisted public fields; old slug redirects if published.
3. Organizer adds guests manually or via confirmed CSV preview; each unique invitation receives a private link.
4. Resend Cron delivers personalized invitations; recipients open `/invite/[token]` without a login.
5. `PUT RSVP` is accepted only while invitation active and before cutoff; guest sees on-screen acknowledgement, no confirmation email. Manually initiated reminders are eligible only if organizer selects them and anti-spam rules permit.
6. Editing guest attendance from `/app` remains possible after cutoff; importing a late guest never bypasses it.

## 8.3 Direct photo upload

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Next.js API
  participant M as MongoDB
  participant R as R2
  B->>A: authorize with organizer session or upload token + file metadata
  A->>M: atomically reserve quota + create upload intent
  A-->>B: short-lived presigned PUT URL + intent ID
  B->>R: direct PUT original file
  B->>A: POST complete(intent ID)
  A->>R: HEAD / limited ranged read for validation
  A->>M: move reserved bytes to used + create READY photo
  A-->>B: photo created; guest-visible immediately
```

**File safety:** accept only JPEG, PNG and WebP by MIME + file-signature validation; <=15 MB; reject SVG/HTML/executable content; restrict `Content-Type` and `Content-Disposition`; enforce CORS for expected Vercel origins; keep R2 object keys opaque. No transformations and no moderation approval. Auto-clean abandoned intents/orphan objects. Report per-file success/failure, enabling partial batch success and retries. EXIF metadata remains in originals because there is no image processing; disclose this privacy trade-off in UI.

## 8.4 Private image delivery through Cloudflare Worker

1. Guest presents wedding-wide VIEW token to Next.js gallery endpoint, or organizer uses session; Next.js verifies current wedding/photo status.
2. API issues **short-lived signed media grants** for photo IDs; each grant binds object key, resource version, wedding, expiration and read scope.
3. Browser fetches Worker URL; **Worker verifies signature/expiry before cache lookup**, rejects malformed/cross-wedding/unapproved/deleted keys and fetches R2 private object on miss.
4. Use only an explicitly controlled post-authorization cache key (e.g., opaque object key + generation), never a public bucket/custom-domain bypass. Do not enable pre-Worker cache on the authorization entrypoint. A previously issued grant may remain valid briefly after deletion until expiry; keep the grant TTL short, and use object-generation/targeted purge for urgent removals.
5. The Worker never independently trusts arbitrary `weddingId`, object key or query parameters supplied by the browser.

**Worker responsibility:** media authorization and delivery only; no planning business logic, session database writes or email sending. Use independent Worker request/error metrics and a shared signing secret delivered through secure environment configuration.

## 8.5 Email batching with MongoDB + Vercel Cron

```mermaid
sequenceDiagram
  participant O as Organizer
  participant A as Next.js API
  participant M as MongoDB Jobs
  participant C as Vercel Cron
  participant R as Resend
  O->>A: Send invitations to selected guests
  A->>M: persist campaign + per-recipient PENDING jobs
  A-->>O: 202 accepted + campaign ID
  loop Each scheduled tick
    C->>A: GET protected dispatch endpoint
    A->>M: atomic claim with lease and eligibility
    A->>R: batch ~20 personalized messages
    R-->>A: accepted IDs or retryable error
    A->>M: mark submitted or schedule backoff
  end
  R->>A: signed delivered/bounced webhook
  A->>M: deduplicated provider event/status update
```

Email job states: `PENDING -> LEASED -> SUBMITTED -> DELIVERED` when provider events are received; or `RETRY_WAIT -> LEASED`; terminal `FAILED` / `BOUNCED` / `COMPLAINED`. Do not display `DELIVERED` merely because the API accepted a message. A lost Cron invocation is harmless because jobs remain pending; a duplicate Cron invocation is safe only with **atomic leases and idempotency**.

**Algorithm (bounded):**

```ts
// Conceptual; not drop-in production code.
async function dispatchDueEmails(runId: string, deadlineMs: number) {
  while (Date.now() < deadlineMs) {
    const jobs = await claimUpTo(20, { leaseOwner: runId, leaseSeconds: 120 });
    if (!jobs.length) break;
    const payload = jobs.map(renderImmutableEmailPayload);
    const batchKey = stableBatchKey(jobs); // never change on retry
    try {
      const result = await resendBatchSend(payload, { idempotencyKey: batchKey });
      await persistProviderResults(jobs, result);
    } catch (e) {
      await scheduleRetryOrFail(jobs, classifyError(e));
    }
  }
}
```

**Implementation safeguards:** preserve an immutable per-recipient payload snapshot, stable batch membership/idempotency key across retries, provider-rate-aware pacing, capped exponential backoff + jitter, maximum attempts, reclamation of expired leases, and per-recipient send status. Resend currently supports up to 100 emails per batch and limited-time provider idempotency; our 20-size design deliberately uses a smaller bound. Exactly-once delivery cannot be guaranteed across permanent provider uncertainty; minimize duplicates and show accurate uncertainty. Manual RSVP reminders **only enter the queue when an organizer triggers them**.

**Cron cadence:** use frequent scheduled dispatch compatible with the actual Vercel plan (propose every minute on Pro), and process multiple 20-email batches per invocation subject to function duration and Resend quotas; one batch per tick is insufficient for 1,000 potential guest records. Vercel Cron sends GET requests and does not guarantee exact timing or retry the invocation itself. The business SaaS should use an eligible commercial hosting plan; a Hobby once-daily Cron is not an acceptable default for timely invitation campaigns.

## 8.6 Data retention and deletion

- Determine the final scheduled **active** event date (fallback main wedding date) and schedule photo retention until **two calendar years after that local date**.
- *Proposed operational default:* send advance deletion notice 30 days beforehand to current Admins; keep notices and deletion jobs idempotent. If last-event date moves, recompute while remaining consistent with the policy and notify as required.
- A daily protected maintenance run finds eligible weddings, invalidates new media grants, removes R2 objects in bounded pages, updates `photos` status/counters, and logs counts and failures. Retention requires object deletion, not merely MongoDB TTL.
- Wedding website remains public until an organizer unpublishes it; photo-retention expiry must not imply automatic website unpublishing.
- Manual account/wedding deletion and exports should have documented support/admin procedures and be tested against privacy obligations; full self-service export is not a separate V1 feature unless approved.

# 9. Security, Multi-Tenancy and Abuse Controls

## 9.1 Tenant boundary enforcement

**Organizer requests:** cookie -> session -> current user -> current wedding ID -> central `OrganizerContext` -> repository queries always include `weddingId`. Any referenced event/vendor/assignee must also resolve under the same tenant. No authorization from client-submitted wedding IDs. Use scoped repository methods; make raw unscoped model access an exception requiring review.

**Guest requests:** signed token -> purpose/version/record-state validation -> `GuestAccessContext {weddingId, scope, invitationId?}` -> only allowed projections/actions. A guest token never upgrades to an organizer session.

**Email and storage:** email job wedding must match recipient wedding; Worker media grants bind wedding and object key; R2 prefixes organize storage but **do not provide authorization**.

**Tenant integration suite:** seed two weddings; attempt cross-wedding read/update/delete, aggregation leakage, alternate owner assignment, guest token swapping, upload intent replay, Worker object-key substitution and bulk-import quota races. All must be denied without disclosing another wedding's presence.

## 9.2 Rate-limit layers and initial thresholds (*Proposed, configurable*)

| Action | Example control | Reason |
|---|---|---|
| Public registration | 5 / IP / hour + WAF | Limit spam weddings. |
| Login | 10 / IP+normalized-account / 15 min | Slow credential guessing without locking whole family networks. |
| Password recovery | 3 / account+IP / hour | Avoid mailbox abuse and enumeration. |
| Organizer invites | 20 / wedding / day | Avoid outbound-email abuse. |
| Guest RSVP updates | 10 / invitation / 10 min | Stop automated mutation. |
| Invalid token attempts | 30 / IP / 5 min | Limit token probing. |
| Vendor discovery | 30 / organizer / hour | Limit paid Places API exposure. |
| Upload authorizations | 20 / upload token / 10 min (burst-tunable) | Guest abuse; combined with wedding bytes quota. |
| Bulk email | Per-wedding recipient quota + provider global rate | Limit spam and Resend charges. |
| CDN image reads | Broad Worker abuse threshold, not tiny IP cap | Avoid blocking 200 guests sharing venue Wi-Fi. |

Use Vercel WAF for coarse IP/path protection, MongoDB `rateLimitCounters` with atomic upsert for account/tenant/token rules, and Cloudflare Worker rate limiting for abusive media requests. For concurrency correctness, quota reservation is atomic; rate limits are not a substitute for authorization. Rate-limit keys should be hashed; do not store raw guest links or passwords. Return HTTP 429 with `Retry-After`; enforce rate limits in backend even if WAF unavailable.

**Do not add arbitrary hard caps** on normal tasks, expenses or events in V1; do enforce invitation capacity, photo bytes and expensive third-party usage. Configuration includes `GUEST_CAPACITY=1000`, `PHOTO_QUOTA_BYTES`, `MAX_UPLOAD_BYTES`, email thresholds and limit windows.

## 9.3 Additional controls

- Validate and sanitize all inputs with Zod plus Mongoose type/enum/index validation; never accept arbitrary MongoDB operators from the client.
- Protect organizer mutations against CSRF, enforce secure cookies, and rate limit authentication endpoints.
- Escape user-generated HTML, validate wedding-site YouTube URL to allowed provider hosts/embeds, and restrict iframe permissions/CSP.
- Restrict Google Places credentials; limit search radius and request field masks; comply with Places attribution and storage rules.
- Validate webhook signatures with raw body and reject replays; filter outbound personal data from structured logs.
- Block direct public R2 object listing; use scoped R2 credentials and separate public cover-media delivery from private gallery data.
- Add anti-abuse protections and an organizer deletion capability because guest uploads publish without approval.
- Apply least-privilege environment secrets; rotate signing keys with a documented key-ID strategy.

# 10. Deployment, Configuration and Observability

## 10.1 Environments

| Environment | Deployment | Data/services |
|---|---|---|
| Local | Next.js dev server; Cloudflare Worker dev environment | Separate dev MongoDB, R2 test bucket, Resend test configuration. |
| Preview/staging | Vercel preview URL | Staging DB, R2 bucket, disabled or restricted email sending; no production Cron. |
| Production | Vercel commercial plan + custom domain + Cloudflare Worker custom media domain | MongoDB Atlas production cluster; private R2; Resend live domain; protected Cron and webhook. |

Use one TypeScript repo; deploy Worker separately from the same repository, but treat it as infrastructure/media adapter rather than a second product backend. Run database migrations/index creation in controlled release steps, not as a dangerous side effect of every request. Verify MongoDB Atlas network access/security, region proximity, connection reuse in Vercel and pool sizing. Do not hardcode provider prices or assumed quotas; verify them at provisioning.

**Configuration inventory:** `MONGODB_URI`, `SESSION_COOKIE_SECRET`, token HMAC signing secrets/key IDs, `R2_ACCOUNT_ID`, `R2_BUCKET`, scoped R2 access credentials, `MEDIA_WORKER_SIGNING_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CRON_SECRET`, Google Places API key, public base URLs, time-zone defaults, rate-limit thresholds, quota bytes, batch size, retry caps and log level. Store in provider secret managers/environment settings; never commit.

**Deployment pipeline:** pull request -> lint/typecheck/unit/integration -> preview build -> security review for schema/API changes -> production migration/index check -> Vercel deployment -> Worker deployment -> smoke tests -> monitoring. Rollback app and Worker in compatible versions; avoid incompatible token formats during rollback.

## 10.2 Logging

Basic structured JSON logs are sufficient for V1: timestamp, severity, requestId, route template, operation, wedding ID **only where safe**, status, duration, provider error code and count. Aggregate warnings for database disconnects, failing Resend batches, photo upload errors, repeated 429/403 spikes, retention deletion failures and Cron backlog. No full tracing platform required.

**Never log:** passwords, Argon2id hashes, raw session IDs, invitations/gallery/upload bearer tokens, password reset URLs, presigned R2 URLs, full guest email lists, complete webhook bodies containing personal data, or unrestricted request paths with embedded tokens. Normalize route templates (`/invite/[token]`).

## 10.3 Health indicators and operating procedures

- Application health: successful `/api/v1/auth/me` for test organizer in private smoke tests, public published wedding rendering, MongoDB connectivity errors.
- Email: pending job age, lease expiries, failed attempts, provider bounces, queue drain after a 1,000-person campaign; manual retry action for permanent failures after correction.
- Storage: per-wedding used/reserved bytes, abandoned upload intents, R2 object failures, Worker authorization failures.
- Cost: Vercel functions/traffic, R2 storage/operations, Resend recipient counts, Places API usage; configure budget alerts independently of app expense tracking.
- Backups: Atlas backup/restore verified; R2 deletion and recovery policy understood; backup cannot be treated as an unlimited gallery-retention extension.

# 11. Error Handling, Consistency and Test Plan

The source PRD defines EC-001–EC-051; these remain required. Later decisions supersede obsolete branches (e.g., no gallery approval and new invitation expiry). The following are high-priority acceptance suites.

| Test group | Required scenarios |
|---|---|
| Auth | Wrong credentials, throttling, session expiry/revocation, CSRF denial, password-reset replay, non-verified-email invitation claim security. |
| Admins | Promote Manager, equal Admin access, reject any Admin demotion/removal, remove Manager, stale sessions revoked, tasks retained/unassigned. |
| Tenancy | Cross-wedding IDs and foreign-key references cannot read/write; guest/view/upload tokens never cross wedding. |
| Event lifecycle | Date/edit ordering, archive/restore with linked records, website public projection, RSVP cutoff when dates change. |
| Tasks/expenses | Low/Medium/High default, one assignee, invalid agreed costs, correct aggregation, optimistic-conflict 409. |
| Guest capacity | Manual and CSV capacity inclusive of +N, concurrent imports, duplicate emails, valid-only partial import, idempotent re-submit. |
| RSVP | Accepted 1..1+N, declined 0, repeat updates, cutoff enforcement, late organizer override, guest-token rotation. |
| Email | 1,000 eligible guest campaign, multi-batch Cron drain, duplicate Cron calls, temporary rate limit, lease recovery, webhook replay and per-recipient status. |
| Media | Unsupported/corrupt/oversized file, R2 outage, partial upload, reservation expiry, 10 GiB race, Worker cache access checks, revoked link, hidden/deleted object. |
| Public site | Unpublished not accessible; old slug redirect; no guest or expense leakage; broken YouTube embed fallback. |
| Operations | Missing secrets fail closed; preview cannot send production email; maintenance cleanup after simulated crash; restored backup tenant integrity. |

**Test pyramid:** Vitest unit tests for services/Zod/token logic; integration tests with a real ephemeral/test MongoDB instance and mocked R2/Resend/Places; Playwright E2E journeys on staging; targeted race tests (two admins/imports/uploads), security tests of bearer tokens and app-versus-public route isolation. Continuous integration should fail on schema-contract drift and forbidden unscoped data access.

# 12. Delivery Plan and Definition of Done

| Phase | Deliverables | Exit criteria |
|---|---|---|
| 0. Foundation | Repo, environments, DB connection, configuration, logging, CI, shared API errors | Preview deploy works and secrets separated. |
| 1. Identity/wedding | Registration/login/sessions/reset, wedding creation, organizer invitations, roles, tenancy | Two weddings cannot access each other; Admin rule holds. |
| 2. Planner core | Events, tasks, expenses, vendors, dashboard, publication and themes | CRUD with accurate summaries, optimistic conflicts, archive/restore. |
| 3. Guests/email | Guest records, CSV import, +N counts, unique links, RSVP cutoff, jobs, Cron, Resend webhook | 1,000-person capacity enforced; bulk emails drain with idempotent retries. |
| 4. Photos/media | R2 presigned direct upload, albums, private Worker/CDN, QR, revocation, quota, retention | No public R2 bypass; 10 GiB cap and deletion tests pass. |
| 5. Hardening/launch | Abuse limits, edge cases, accessibility, load/security tests, restore drills, rollout | PRD acceptance + critical tests green; logs, backup and on-call procedures documented. |

**Definition of Done:** all agreed V1 flows work across desktop/mobile; production is deployed on Vercel; private media and tenant isolation are proven; all critical edge cases have automated coverage; email campaign processing/retention jobs are verified in staging; public website is opt-in published; privacy notices, terms, data handling and operational recovery are ready for public use.

# 13. Residual Low-Level Defaults and Risks

The product-level requirements are frozen. The points below are explicit implementation defaults or operational risks, **not new product features**:

| Item | Proposed handling / validation needed |
|---|---|
| Exact RSVP cutoff instant | 00:00 wedding-local time seven days before first active event; never silently reopen after closure. Confirm in acceptance tests. |
| No-event cutoff | Main wedding date fallback; late event creation must not reopen a previously closed RSVP. |
| 10 GB definition | Use 10 GiB (10 × 1024³ bytes) in config and UI label; if product wording requires decimal GB, change once consistently. |
| Retention notice | Send 30 days before two-year deadline; verify legal/privacy communication obligations. |
| Photo deletion revocation | Short media-grant validity means brief residual access possible; urgent take-down may need purge/object-generation. |
| Guest email claim | No verification requires careful handling of pre-registered but unowned addresses; invite acceptance must prove email-link control. |
| Hosting/Scheduling | Vercel Cron is a legacy mechanism and new projects may use Vercel Schedules with an equivalent protected handler. Provision a plan with frequent runs and commercial use permitted. |
| Operational quotas | MongoDB, Resend, Cloudflare and Vercel account limits/tiers verified before launch; thresholds centrally configurable. |
| Public gallery originals | No processing implies large files and preserved EXIF; use pagination/lazy loading and transparent guest disclosure. |
| Admin lockout | No Admin removal or transfer in V1; password recovery is primary mechanism; exceptional account-access issues require documented support handling, not hidden role bypass. |
| Places provider | Verify field-mask, caching and attribution restrictions in current Google API terms. |

# 14. Reference Documentation

**Product source:** Make My Marriage V1 PRD, revision 1.2 (Errors & Edge Cases), plus the user-approved architecture decisions through 23 December 2026.

**Official implementation references (consult again when provisioning):**

1. Vercel Cron Jobs / scheduling: https://vercel.com/docs/schedules/cron-jobs
2. Vercel plan and commercial-use rules: https://vercel.com/pricing and https://vercel.com/legal/terms
3. Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
4. Cloudflare R2 CORS: https://developers.cloudflare.com/r2/buckets/cors/
5. Cloudflare Workers Cache API: https://developers.cloudflare.com/workers/runtime-apis/cache/
6. Resend batch/idempotency: https://resend.com/features/email-api and https://resend.com/changelog/batch-idempotency-keys
7. MongoDB indexes/TTL: https://www.mongodb.com/docs/manual/core/indexes/index-properties/
8. MongoDB transactions: https://www.mongodb.com/docs/manual/core/transactions/
9. Mongoose schema/optimistic concurrency: https://mongoosejs.com/docs/guide.html
10. Resend signed webhooks: https://resend.com/changelog/managing-webhooks-via-api

---

**Document governance:** This SDD is the engineering baseline for V1. Future product changes must update the PRD, affected API/schema contracts, migration/testing impact and this document together. No assumptions above should be interpreted as completed deployment or security certification.
