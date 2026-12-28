# MAKE MY MARRIAGE — V1
## REST API Design Document

**Version:** 1.0 · **Date:** 24 December 2026 · **Status:** Implementation-ready contract baseline (proposed low-level defaults labeled)  
**System:** Full-stack Next.js modular monolith / TypeScript / Zod / MongoDB Atlas + Mongoose  
**Sources:** Approved Make My Marriage V1 PRD; System Design Document v1.0; **Database Design Document v1.2 (authoritative for persistence and 13-collection boundary)**.

> **Design objective.** Make every app-to-backend interaction implementable and testable without creating any new MongoDB application collection. Product decisions are fixed; some precise API-level wire conventions and validation limits are engineering defaults requiring final integration-test validation.

### Document control

| Item | Contract |
|---|---|
| Namespace | `/api/v1` for public, guest, and organizer APIs; dedicated `/api/internal/cron/*` and `/api/webhooks/*` for automation/providers. |
| Runtime | Next.js Route Handlers (`route.ts`), Node.js runtime; no Express and no Auth.js. |
| Storage | **Exactly 13 MongoDB collections**, including exact `wedddings_memberships` spelling. |
| Auth | Custom Argon2id login and MongoDB session cookie; guest bearer link is strictly purpose-scoped. |
| Email dispatch | Resend with durable `email_jobs` records; Vercel Cron multiple batches of about 20. |
| Planned scale | 10–50 initial weddings; ≤1,000 invited people **including companions** per wedding; 10 GB per wedding. |
| Versioned artifacts | Zod DTOs are source of truth; emitted OpenAPI specification and contract test fixtures produced in CI. |

### Authority and differences from the older SDD

1. Database Design **v1.2** supersedes outdated SDD references to any additional collection (e.g., separate invitation, RSVP, album, slug, email-batch, webhook-event, upload-intent, or rate-limit collections).
2. `users.email` is the trimmed original (case preserved), and `users.emailNormalized` is the server-derived lowercase unique lookup key. API never accepts `emailNormalized` from clients.
3. **Members/roles reside only in `wedddings_memberships`**, not `users`. Admins can promote Managers, but cannot remove or demote any Admin.
4. All RSVP invitation access stops **seven calendar days before the first ACTIVE event** (wedding-date fallback). Manager invitation expires **seven days after first actual send**. Gallery VIEW and UPLOAD share links do not automatically expire, but can be revoked.
5. The endpoint paths below are canonical for implementation. They retain the SDD route families and add explicitly documented support reads such as campaign status and organizer media grants. They do not add product modules or database collections.


# 1. Approved Database Boundary and API Modules

| # | Exact collection | API domains using it |
|---:|---|---|
| 1 | `users` | Authentication, account read, organizer profiles. |
| 2 | `sessions` | Login/logout/current session. |
| 3 | `password_reset_tokens` | Password recovery. |
| 4 | `weddings` | Wedding CRUD, public site, counters, token versions, retention. |
| 5 | `wedddings_memberships` | Active wedding resolution, Admin/Manager access. |
| 6 | `wedding_member_invitations` | Pending/accepted/revoked organizer invitations. |
| 7 | `events` | Event functions, schedule, archiving. |
| 8 | `tasks` | Planning tasks and assignees. |
| 9 | `vendors` | Saved vendor contacts. |
| 10 | `guests` | Household invitations, +N, RSVP, CSV imports. |
| 11 | `expenses` | Agreed costs. |
| 12 | `photos` | Upload reservations, photo metadata, deletion. |
| 13 | `email_jobs` | Invitation/reminder jobs, campaigns/batches/webhooks. |

**Absolutely no additional application-managed MongoDB collection may be created without user approval.** Embedded subdocuments and indexes are permitted. Cloudflare R2 objects are not MongoDB collections. The named `wedddings_memberships` collection must be explicitly specified in the Mongoose model factory's third argument.

## 1.1 Component routing

```mermaid
flowchart LR
  UI[Next.js browser & server UI] --> RH[Next.js /api/v1 Route Handlers]
  RH --> Z[Zod validation]
  Z --> AU[Session or purpose-token context]
  AU --> SV[Domain services]
  SV --> RP[Wedding-scoped Mongoose repositories]
  RP --> DB[(MongoDB Atlas: 13 collections)]
  SV --> R2[Cloudflare R2 / media Worker]
  SV --> RES[Resend API]
  CR[Vercel Cron] --> IC[/api/internal/cron]
  IC --> SV
  RES --> WH[/api/webhooks/resend]
  WH --> SV
```

A Route Handler is thin: parse → authenticate → authorize → validate → call domain service → serialize safe DTO. Internal server components may invoke the same services directly; they must never skip authorization/tenancy boundaries.


# 2. HTTP, Security and Response Standards

## 2.1 Request conventions

| Concern | Wire-level contract |
|---|---|
| Origin | First-party same-origin application; organizer session is a Secure, HttpOnly, SameSite=Lax cookie (cookie name and CSRF transport proposed below). |
| Content type | JSON (`application/json; charset=utf-8`) for write endpoints, except signed R2 PUT directly to Cloudflare and raw Resend webhooks. |
| IDs | Public resource IDs are 24-hex MongoDB ObjectId strings. Never accept a client `weddingId` as an authorization source. |
| Dates | UTC instants ISO 8601 ending `Z`; wedding/event local days `YYYY-MM-DD`; event local clock `HH:mm`; wedding has IANA timeZone. |
| Money | `agreedCostPaise` = positive safe integer; do not use floating INR values; no budget/paid fields. |
| Mutability | `PATCH` permits allowlisted changes only; unknown fields rejected; read-only IDs and server counters never accepted. |
| Idempotency | Use `Idempotency-Key` on creation/queuing where indicated; operation identifiers persist on the target `weddings`, `guests`, `photos` or `email_jobs` only. |
| Optimistic concurrency | Read responses return `ETag: "vN"`. Writes requiring concurrency send `If-Match: "vN"`; mismatches are `409 VERSION_CONFLICT`. Missing precondition is `428 PRECONDITION_REQUIRED` (proposed). |
| Pagination | `?limit=25&cursor=...` for lists; default 25, max 100. Cursor is opaque, signed and scoped to wedding, filters and sort; response includes `nextCursor` or null. |
| Request correlation | Response includes `meta.requestId`; internal logs use route templates and never log token paths verbatim. |
| Time zones | RSVP cutoff = 00:00 wedding-local time exactly seven calendar days before first active event; no-event fallback `mainWeddingDate`; once `rsvpClosedAt` recorded, reschedule never silently reopens. |

**API visibility:** `/api/v1/public/*` returns only published public fields. `/api/v1/invitations/*` returns only a single household's token-scoped data. `/api/v1/gallery/*` is VIEW scope. `/api/v1/photos/upload-intents*` accepts organizer sessions or UPLOAD tokens, never VIEW alone.

**Recommended CSRF pattern (proposed):** require an application-defined `X-CSRF-Token` bound to the session on all cookie-authenticated POST/PATCH/PUT/DELETE requests, plus Origin/Referer checks. For bearer-token-only guest operations, validate purpose and rely on explicit bearer submission; do not mix cookie and bearer credentials ambiguously. Disallow permissive CORS on private endpoints. Auth responses set `Cache-Control: no-store`; public published wedding GET may use controlled caching and revalidation.

## 2.2 Response envelopes

**Success**

```json
{
  "data": { "id": "507f1f77bcf86cd799439011" },
  "meta": { "requestId": "req_abc123" }
}
```

**Paginated success**

```json
{
  "data": [{ "id": "507f1f77bcf86cd799439011", "name": "Haldi" }],
  "meta": { "requestId": "req_abc123", "page": { "limit": 25, "nextCursor": null } }
}
```

**Failure**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the request fields.",
    "details": [{ "field": "email", "issue": "Invalid email address" }]
  },
  "meta": { "requestId": "req_abc123" }
}
```

For an empty list return `data: []`, not `null`. For a successful deletion return a typed JSON result rather than 204 (helps consistent clients). `202` means queued, **not** that an email was delivered or an R2 object deleted.

## 2.3 Status and error catalog

| HTTP | Codes | Behavior |
|---:|---|---|
| 200 / 201 / 202 | OK / CREATED / ACCEPTED | Respect `201` new resource and `202` durable async request. |
| 400 | BAD_JSON, BAD_QUERY, INVALID_OBJECT_ID | Malformed input/path. |
| 401 | UNAUTHENTICATED, INVALID_CREDENTIALS, RESET_TOKEN_INVALID, INVITATION_INVALID, GALLERY_LINK_INVALID | Missing/invalid credential; do not reveal foreign resource existence. |
| 403 | FORBIDDEN_ROLE, CSRF_REJECTED, ADMIN_IMMUTABLE, UPLOAD_LINK_REVOKED | Identity accepted but action disallowed. |
| 404 | NOT_FOUND | Absent OR other wedding. Do not leak tenant existence. |
| 409 | VERSION_CONFLICT, DUPLICATE_GUEST_EMAIL, SLUG_TAKEN, ALREADY_HAS_WEDDING, INVITE_ALREADY_PENDING, DUPLICATE_OPERATION | Domain/uniqueness/version conflict. |
| 410 | INVITATION_EXPIRED, INVITE_EXPIRED, RSVP_CLOSED, UPLOAD_EXPIRED | Previously valid but no longer usable; guest page shows generic expired message. |
| 413 | CSV_TOO_LARGE, UPLOAD_TOO_LARGE | Limits on incoming data/file. |
| 422 | VALIDATION_ERROR, GUEST_CAPACITY_EXCEEDED, PHOTO_QUOTA_EXCEEDED, INVALID_ATTENDEE_COUNT, INVALID_REFERENCE | Valid syntax but invalid business/field constraints. |
| 428 | PRECONDITION_REQUIRED | Required If-Match missing; proposed default. |
| 429 | RATE_LIMITED, EMAIL_QUOTA_EXCEEDED | Include `Retry-After` when useful. |
| 500 / 502 / 503 | INTERNAL_ERROR, UPSTREAM_UNAVAILABLE, SERVICE_UNAVAILABLE | Generic client text; structured log with requestId; never leak secrets. |

**Information-disclosure rule:** Authentication endpoints never enumerate registered accounts, except registration may report generic `EMAIL_IN_USE`. A resource ID from another wedding maps to 404. A forged token maps to generic 401/404; a genuine expired token may map to 410 without leaking any invitation details.

## 2.4 Authorization roles

| Role/context | Allowed |
|---|---|
| Public visitor | Only published wedding public website fields. |
| Logged-in user with no wedding | Create wedding, accept eligible organizer invite, manage own auth. |
| Manager | All planning CRUD, RSVPs, website publication, photos and email campaigns, but not organizer-role administration. |
| Admin | All Manager actions; invite/promote/remove **Managers**; cannot demote/remove an Admin, including self. |
| Guest RSVP token | Only its own household RSVP before cutoff. |
| Gallery VIEW token | View albums/READY photos and request bounded read grants; never upload. |
| Gallery UPLOAD token | Reserve/finalize eligible image uploads; no read permission. |
| Cron secret | Email dispatcher and maintenance endpoints only. |
| Resend webhook | Verified provider event updates only. |

**Member authority:** Resolve session → user → ACTIVE `wedddings_memberships` → wedding. `users` does not own role/weddingId. After Manager removal, all subsequent route checks fail even if a cookie has not yet been physically revoked.

## 2.5 Validation primitives (Zod)

| Name | Rule |
|---|---|
| `ObjectIdString` | 24-character hexadecimal string. |
| `LocalDate` | Valid `YYYY-MM-DD` calendar date. |
| `LocalTime` | Valid 24-hour `HH:mm` clock time. |
| `UtcInstant` | ISO 8601 UTC instant. |
| `EmailInput` | Trim 1–254 chars, RFC-like syntax accepted by Zod; normalize server-side only. |
| `SlugInput` | Proposed lowercase kebab-case ASCII 3–80 chars; reserve `/app`, `/api`, `/invite`, etc. if using root paths. |
| `GeoPoint` | Latitude −90..90, longitude −180..180; both present together. |
| `PositivePaise` | Safe integer >0. |
| `CompanionsAllowed` | Integer ≥0, constrained by remaining wedding capacity. |
| `FileUpload` | JPEG, PNG or WebP; original file max 15 MB (proposed exact byte limit 15 × 1024²); verified MIME + signature server-side. |
| `NoUnknownFields` | All mutation bodies `.strict()`; never allow client Mongoose operator keys or `$`/dot injection. |

The frontend may display friendly labels but must not bypass these server constraints. Server-generated properties (`weddingId`, `createdByUserId`, counters, status timestamps, `emailNormalized`, security token versions) are never mass-assignment inputs.


# 3. Canonical DTOs and Input Schemas

The following are **wire contracts** (not necessarily literal Mongoose documents). An `id` is a string; all `version` fields are the underlying optimistic `__v`. Raw security tokens, hashes, R2 object keys and internal job leases are deliberately excluded from normal read DTOs.

## 3.1 Authentication and wedding

| DTO / input | Fields and validation |
|---|---|
| `RegisterRequest` | `name:string` trimmed 1–120; `email:string` trimmed valid; `password:string` proposed 12–128 chars. Reject `emailNormalized`, `role`, `weddingId`. |
| `LoginRequest` | `email:string`, `password:string`; login lookup by normalized email. |
| `AuthSessionDTO` | `{user:{id,name,email},membership:null&#124;{id,weddingId,role},wedding:null&#124;{id,title,slug}}`. Includes **original `email`** case, not hash. |
| `CreateWeddingRequest` | `{title,coupleNames:{partner1,partner2},mainWeddingDate,timeZone,city}`; no automatic publish. |
| `WeddingPatch` | Optional subset of `title,coupleNames,mainWeddingDate,timeZone,city`; require at least one field. |
| `WeddingDTO` | `{id,title,coupleNames,mainWeddingDate,timeZone,city,slug,theme,websiteStatus,invitedPeopleCount,guestCapacityLimit,storageUsedBytes,storageReservedBytes,storageQuotaBytes,rsvpEditableUntil,photoRetentionAt,version}`. |
| `WebsitePatch` | Optional `{theme:"CLASSIC"&#124;"ROYAL"&#124;"MODERN",slug:string,youtubeLiveUrl:string&#124;null}`. Validated video origin. |
| `WebsiteDTO` | `{slug,theme,websiteStatus,publishedAt,youtubeLiveUrl,version}`. |
| `DashboardDTO` | `{upcomingEvents,taskCounts,agreedCostTotalPaise,guestCounts,storage}`; aggregates are tenant-filtered. |

## 3.2 Organizers, events, tasks, vendors, expenses

| DTO / input | Fields and validation |
|---|---|
| `OrganizerDTO` | `{id,membershipId,name,email,role:"ADMIN"&#124;"MANAGER",joinedAt}`. Do not expose member's sessions or hashes. |
| `InviteSummaryDTO` | `{id,emailNormalized,displayName,status,sentAt,expiresAt}`; normalized address is relevant to invitation matching. |
| `InviteAcceptanceDTO` | `{invitationId,recipientEmail,displayName,weddingTitle,expiresAt}`; only minimal public join context. |
| `EventCreate / EventPatch` | Required create `{name,dateLocal}`; optional `startTimeLocal,endTimeLocal,venueName,address,city,country,location:{latitude,longitude}&#124;null,placeId,description,dressCode,sortOrder`. |
| `EventDTO` | Event fields plus `{id,status:"ACTIVE"&#124;"ARCHIVED",version,createdAt,updatedAt}`. |
| `TaskCreate / TaskPatch` | `title` required create; optional `description,eventId&#124;null,assigneeUserId&#124;null,dueAt&#124;null,status:TODO&#124;IN_PROGRESS&#124;COMPLETED,priority:LOW&#124;MEDIUM&#124;HIGH`; defaults TODO/MEDIUM. |
| `TaskDTO` | Task fields plus id, assigned organizer summary, completedAt, version/timestamps. |
| `VendorCreate / VendorPatch` | Required `{name,category}` create; optional `phone,email,address,placeId,eventIds:ObjectId[],notes`; no vendor booking/payment. |
| `VendorDTO` | Vendor fields plus id, version/timestamps. |
| `ExpenseCreate / ExpensePatch` | Required create `{title,category,agreedCostPaise}`; optional `eventId:null&#124;ObjectId,vendorId:null&#124;ObjectId,notes`; integer INR paise only. |
| `ExpenseDTO` | Expense fields plus id, version/timestamps; label `agreedCostPaise`, never amount paid. |
| `ExpenseSummaryDTO` | `{totalAgreedCostPaise,byGroup:[{key,count,agreedCostPaise}]}`. |

## 3.3 Guests, campaigns, photos

| DTO / input | Fields and validation |
|---|---|
| `GuestCreate` | `{name,email,companionsAllowed?:number}`; `email` input normalized server-side for `guests.emailNormalized`; default companions 0. |
| `GuestPatch` | Optional `{name,email,companionsAllowed}`; cannot set `weddingId`, token version, or counters. |
| `GuestDTO` | `{id,name,emailNormalized,companionsAllowed,invitationStatus,rsvpStatus,attendeeCount,respondedAt,version,createdAt}`. Original guest email is not a dedicated field in approved DB schema. |
| `GuestSummaryDTO` | `{invitationRecords,invitedPeopleCount,remainingCapacity,confirmedAttendees,acceptedHouseholds,pendingHouseholds,declinedHouseholds}`. |
| `RsvpMutation` | `{status:"ACCEPTED"&#124;"DECLINED"&#124;"PENDING",attendeeCount:number}`. ACCEPTED ≥1 and ≤1+N; otherwise count 0. Guest public PUT permits ACCEPTED/DECLINED only; organizer PATCH may set PENDING. |
| `GuestInvitationDTO` | `{name,companionsAllowed,rsvpStatus,attendeeCount,editableUntil,weddingTitle}`; no other households. |
| `CsvPreviewRequest` | `{csvText:string}` (UTF-8; max 256 KiB and 2,000 rows proposed); headers `name,email,additionalGuests`. |
| `CsvPreviewDTO` | `{previewDigest,expiresAt,rows:[{rowNumber,name,email,additionalGuests,valid,errors:[]}],summary:{validRows,invalidRows,duplicateRows,newCapacity,capacityRemaining}}`. Rows bounded to preview limit. |
| `CsvCommitRequest` | `{csvText,previewDigest,selectedRowNumbers?:number[],importKey:string}`; preview token binds wedding, actor, canonical CSV digest and expiry. |
| `CsvImportResultDTO` | `{importedRows,skippedRows,capacityAdded,issues:[{rowNumber,code}]}`; no automatic mail send. |
| `CampaignAcceptedDTO` | `{campaignKey,queuedCount,skippedCount}`; `202` accepted only into `email_jobs`. |
| `CampaignSummaryDTO` | `{campaignKey,type,requestedAt,total,byStatus:{PENDING?,SUBMITTED?,DELIVERED?,FAILED?,...}}`, statuses derived from jobs. |
| `PhotoDTO` | `{id,eventId,originalFilename,mimeType,sizeBytes,uploadedAt,version}`; never expose objectKey or direct private R2 URL. |
| `UploadReservationDTO` | `{photoId,uploadRequestKey,method:"PUT",url,headers,expiresAt,status}` or per-file `{error}`; presigned URL never logged. |
| `MediaGrantDTO` | `{photoId,url,expiresAt}`; Worker URL short-lived, permission-bound. |
| `MediaLinksDTO` | `{view:{enabled,url,version},upload:{enabled,url,version,qrPayload}}`; strictly organizer-only. |
| `Page<T>` | `{data:T[],meta:{requestId,page:{limit,nextCursor}}}`. |

**Visibility note:** Original-case email preservation is explicitly approved for `users`, not automatically for every guest record. Current guest database design stores `emailNormalized`; do not silently add a guest `email` field as a requirement.


# 4. Endpoint Directory

Paths in this directory are **relative to `/api/v1`** unless explicitly starting `/api/internal` or `/api/webhooks`. Method/path combinations are unique; path parameters like `:id` are always validated before DB access.


## 4.1 Authentication

| Method | Path | Access | Status |
|---|---|---|---|
| `POST` | `/auth/register` | Public | 201 |
| `POST` | `/auth/login` | Public | 200 |
| `POST` | `/auth/logout` | Organizer session | 200 |
| `GET` | `/auth/me` | Organizer session | 200 |
| `POST` | `/auth/password-reset/request` | Public | 202 |
| `POST` | `/auth/password-reset/confirm` | Public, valid reset token | 200 |


## 4.2 Wedding & dashboard

| Method | Path | Access | Status |
|---|---|---|---|
| `POST` | `/weddings` | Logged-in user with no ACTIVE membership | 201 |
| `GET` | `/wedding` | Organizer | 200 |
| `PATCH` | `/wedding` | Organizer | 200 |
| `GET` | `/dashboard` | Organizer | 200 |


## 4.3 Organizers & invitations

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/organizers` | Organizer | 200 |
| `POST` | `/organizer-invitations` | Admin | 202 |
| `POST` | `/organizer-invitations/:id/resend` | Admin | 202 |
| `DELETE` | `/organizer-invitations/:id` | Admin | 200 |
| `GET` | `/organizer-invitations/acceptance/:token` | Valid invitation bearer token | 200 |
| `POST` | `/organizer-invitations/accept` | Valid invitation token + logged-in matching account or secure invitation-mediated registration | 200 |
| `PATCH` | `/organizers/:membershipId/role` | Admin | 200 |
| `DELETE` | `/organizers/:membershipId` | Admin | 200 |


## 4.4 Events

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/events` | Organizer | 200 |
| `POST` | `/events` | Organizer | 201 |
| `GET` | `/events/:id` | Organizer | 200 |
| `PATCH` | `/events/:id` | Organizer | 200 |
| `POST` | `/events/:id/archive` | Organizer | 200 |
| `POST` | `/events/:id/restore` | Organizer | 200 |


## 4.5 Tasks

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/tasks` | Organizer | 200 |
| `POST` | `/tasks` | Organizer | 201 |
| `GET` | `/tasks/:id` | Organizer | 200 |
| `PATCH` | `/tasks/:id` | Organizer | 200 |
| `DELETE` | `/tasks/:id` | Organizer | 200 |


## 4.6 Expenses

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/expenses` | Organizer | 200 |
| `POST` | `/expenses` | Organizer | 201 |
| `GET` | `/expenses/:id` | Organizer | 200 |
| `PATCH` | `/expenses/:id` | Organizer | 200 |
| `DELETE` | `/expenses/:id` | Organizer | 200 |
| `GET` | `/expenses/summary` | Organizer | 200 |


## 4.7 Vendors

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/vendors` | Organizer | 200 |
| `POST` | `/vendors` | Organizer | 201 |
| `GET` | `/vendors/:id` | Organizer | 200 |
| `PATCH` | `/vendors/:id` | Organizer | 200 |
| `DELETE` | `/vendors/:id` | Organizer | 200 |
| `GET` | `/vendors/discover` | Organizer | 200 |


## 4.8 Guests & CSV

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/guests` | Organizer | 200 |
| `POST` | `/guests` | Organizer | 201 |
| `GET` | `/guests/summary` | Organizer | 200 |
| `GET` | `/guests/:id` | Organizer | 200 |
| `PATCH` | `/guests/:id` | Organizer | 200 |
| `DELETE` | `/guests/:id` | Organizer | 200 |
| `PATCH` | `/guests/:id/rsvp` | Organizer | 200 |
| `POST` | `/guests/import/preview` | Organizer | 200 |
| `POST` | `/guests/import` | Organizer | 200 |
| `GET` | `/guests/:id/invitation-link` | Organizer | 200 |
| `POST` | `/guests/:id/invitation-link/rotate` | Organizer | 200 |


## 4.9 Guest invitations & email

| Method | Path | Access | Status |
|---|---|---|---|
| `POST` | `/guest-invitations/send` | Organizer | 202 |
| `POST` | `/guest-invitations/remind` | Organizer | 202 |
| `GET` | `/email-campaigns` | Organizer | 200 |
| `GET` | `/email-campaigns/:campaignKey` | Organizer | 200 |


## 4.10 Guest RSVP (private)

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/invitations/:token` | Valid GUEST_INVITE bearer | 200 |
| `PUT` | `/invitations/:token/rsvp` | Valid GUEST_INVITE bearer | 200 |


## 4.11 Public website

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/public/weddings/:slug` | Public only when PUBLISHED | 200 |
| `PATCH` | `/wedding/website` | Organizer | 200 |
| `POST` | `/wedding/website/publish` | Organizer | 200 |
| `POST` | `/wedding/website/unpublish` | Organizer | 200 |


## 4.12 Private gallery

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/gallery/:token/albums` | Valid wedding VIEW token | 200 |
| `GET` | `/gallery/:token/photos` | Valid wedding VIEW token | 200 |
| `POST` | `/gallery/:token/media-grants` | Valid wedding VIEW token | 200 |


## 4.13 Photos & uploads

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/photos` | Organizer | 200 |
| `POST` | `/photos/media-grants` | Organizer | 200 |
| `POST` | `/photos/upload-intents` | Organizer session or valid wedding UPLOAD bearer | 201 |
| `POST` | `/photos/upload-intents/:id/complete` | Same initiating organizer or same still-valid UPLOAD bearer | 200 |
| `DELETE` | `/photos/:id` | Organizer | 202 |


## 4.14 Sharing links

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/wedding/media-links` | Organizer | 200 |
| `PATCH` | `/wedding/media-links` | Organizer | 200 |
| `POST` | `/wedding/gallery-link/rotate` | Organizer | 200 |
| `POST` | `/wedding/upload-link/rotate` | Organizer | 200 |


## 4.15 Internal & provider

| Method | Path | Access | Status |
|---|---|---|---|
| `GET` | `/api/internal/cron/dispatch-emails` | `Authorization: Bearer CRON_SECRET` | 200 |
| `GET` | `/api/internal/cron/daily-maintenance` | `Authorization: Bearer CRON_SECRET` | 200 |
| `POST` | `/api/webhooks/resend` | Verified Resend signed webhook | 200 |


# 5. Detailed Endpoint Contracts

Every endpoint below specifies its inputs, successful wire response, core business semantics, expected domain errors, and collection touch points. Shared validation, page envelopes, security and ETag behavior are specified once in Sections 2–3. The `error` values list important domain errors in addition to generic malformed JSON, auth, rate-limit and server-error cases.


## 5.1 Authentication


### `POST /auth/register`

- **Access:** Public.
- **Request:** `RegisterRequest {name,email,password}`.
- **Success:** `201 AuthSessionDTO` + Set-Cookie.
- **Server behavior:** Normalize email server-side, preserve `users.email` trimmed/original case, create Argon2id hash and Mongo session; no verification email. Reject duplicate normalized email with `409`.
- **Relevant errors:** `EMAIL_IN_USE, VALIDATION_ERROR, RATE_LIMITED`.
- **Persistence:** `users, sessions`.


### `POST /auth/login`

- **Access:** Public.
- **Request:** `LoginRequest {email,password}`.
- **Success:** `200 AuthSessionDTO` + Set-Cookie.
- **Server behavior:** Case-insensitive account lookup via `emailNormalized`; verify Argon2id; rotate session on login. Generic invalid-credentials response.
- **Relevant errors:** `INVALID_CREDENTIALS, ACCOUNT_DISABLED, RATE_LIMITED`.
- **Persistence:** `users, sessions`.


### `POST /auth/logout`

- **Access:** Organizer session.
- **Request:** No body; CSRF header.
- **Success:** `200 {loggedOut:true}`; expire cookie.
- **Server behavior:** Idempotently revoke current session by stored hash; return cookie-clearing headers.
- **Relevant errors:** `UNAUTHENTICATED, CSRF_REJECTED`.
- **Persistence:** `sessions`.


### `GET /auth/me`

- **Access:** Organizer session.
- **Request:** No body.
- **Success:** `200 AuthSessionDTO`.
- **Server behavior:** Return safe user and current ACTIVE membership/wedding summary; `wedding:null` allowed before onboarding. Never return hash, normalized email by default or token.
- **Relevant errors:** `UNAUTHENTICATED`.
- **Persistence:** `users, sessions, wedddings_memberships, weddings`.


### `POST /auth/password-reset/request`

- **Access:** Public.
- **Request:** `{email}`.
- **Success:** `202 {accepted:true}`.
- **Server behavior:** Return identical response for known and unknown emails. Create expiring signed reset record and `PASSWORD_RESET` email job for known email; bounded rate limiting.
- **Relevant errors:** `VALIDATION_ERROR, RATE_LIMITED`.
- **Persistence:** `users, password_reset_tokens, email_jobs`.


### `POST /auth/password-reset/confirm`

- **Access:** Public, valid reset token.
- **Request:** `{token,newPassword}`.
- **Success:** `200 {passwordChanged:true}`.
- **Server behavior:** Atomically consume token and update Argon2id hash, increment `authVersion`, revoke all existing sessions; expiry enforced in service.
- **Relevant errors:** `RESET_TOKEN_INVALID, RESET_TOKEN_EXPIRED, VALIDATION_ERROR`.
- **Persistence:** `users, password_reset_tokens, sessions`.


## 5.2 Wedding & dashboard


### `POST /weddings`

- **Access:** Logged-in user with no ACTIVE membership.
- **Request:** `CreateWeddingRequest` + optional `Idempotency-Key`.
- **Success:** `201 WeddingDTO`.
- **Server behavior:** Transaction: create wedding DRAFT and first ADMIN membership. One wedding per account. Generate collision-safe slug and deduplicated `slugKeys`. Event templates optional afterward; never auto-publish.
- **Relevant errors:** `ALREADY_HAS_WEDDING, SLUG_TAKEN, VALIDATION_ERROR`.
- **Persistence:** `weddings, wedddings_memberships`.


### `GET /wedding`

- **Access:** Organizer.
- **Request:** No body.
- **Success:** `200 WeddingDTO` + `ETag`.
- **Server behavior:** Resolve wedding strictly from current ACTIVE membership; include capacity/quota summaries but never raw gallery tokens in this read.
- **Relevant errors:** `UNAUTHENTICATED, NO_ACTIVE_WEDDING`.
- **Persistence:** `weddings, wedddings_memberships`.


### `PATCH /wedding`

- **Access:** Organizer.
- **Request:** `WeddingPatch` + `If-Match`.
- **Success:** `200 WeddingDTO` + new `ETag`.
- **Server behavior:** Update title/couple names/main date/city/timeZone. Recompute RSVP/retention derived dates; closed RSVP never silently reopens.
- **Relevant errors:** `VERSION_CONFLICT, VALIDATION_ERROR, RSVP_ALREADY_CLOSED`.
- **Persistence:** `weddings, events`.


### `GET /dashboard`

- **Access:** Organizer.
- **Request:** No body.
- **Success:** `200 DashboardDTO`.
- **Server behavior:** Perform tenant-filtered aggregates of events, task statuses, agreed-cost totals, invited/confirmed counts, latest wedding and storage quota state.
- **Relevant errors:** `NO_ACTIVE_WEDDING`.
- **Persistence:** `weddings, events, tasks, guests, expenses, photos`.


## 5.3 Organizers & invitations


### `GET /organizers`

- **Access:** Organizer.
- **Request:** `?includePending=true` (optional).
- **Success:** `200 {members:OrganizerDTO[],pendingInvitations:InviteSummaryDTO[]}`.
- **Server behavior:** Join ACTIVE membership to safe `users` projection, read pending member invitations scoped by wedding.
- **Relevant errors:** `UNAUTHENTICATED`.
- **Persistence:** `wedddings_memberships, users, wedding_member_invitations`.


### `POST /organizer-invitations`

- **Access:** Admin.
- **Request:** `{email,displayName?}` + `Idempotency-Key`.
- **Success:** `202 InviteSummaryDTO`.
- **Server behavior:** Only ADMIN can invite; recipient email normalized; persist pending email-bound invitation and queue `MANAGER_INVITE` job; expiry = 7 days after first provider acceptance, not creation.
- **Relevant errors:** `FORBIDDEN_ROLE, ALREADY_MEMBER, INVITE_ALREADY_PENDING, EMAIL_QUOTA_EXCEEDED`.
- **Persistence:** `wedding_member_invitations, email_jobs`.


### `POST /organizer-invitations/:id/resend`

- **Access:** Admin.
- **Request:** `Idempotency-Key`.
- **Success:** `202 InviteSummaryDTO`.
- **Server behavior:** Rotate token version, revoke old link, enqueue send. Never make expiration earlier because an earlier email job was merely queued.
- **Relevant errors:** `INVITE_NOT_PENDING, NOT_FOUND, RATE_LIMITED`.
- **Persistence:** `wedding_member_invitations, email_jobs`.


### `DELETE /organizer-invitations/:id`

- **Access:** Admin.
- **Request:** No body.
- **Success:** `200 {revoked:true}`.
- **Server behavior:** Mark PENDING as REVOKED and cancel sendable related jobs where safe; already-sent mail may arrive but acceptance is rejected.
- **Relevant errors:** `INVITE_NOT_PENDING, NOT_FOUND`.
- **Persistence:** `wedding_member_invitations, email_jobs`.


### `GET /organizer-invitations/acceptance/:token`

- **Access:** Valid invitation bearer token.
- **Request:** No body.
- **Success:** `200 InviteAcceptanceDTO`.
- **Server behavior:** Minimal recipient/event context for join UI. Enforce PENDING, first-send timestamp, 7-day expiry and version. No wedding private data.
- **Relevant errors:** `INVITE_TOKEN_INVALID, INVITE_EXPIRED, INVITE_REVOKED`.
- **Persistence:** `wedding_member_invitations`.


### `POST /organizer-invitations/accept`

- **Access:** Valid invitation token + logged-in matching account or secure invitation-mediated registration.
- **Request:** `{token}`; account authenticated or established via invited mailbox flow.
- **Success:** `200 OrganizerDTO`.
- **Server behavior:** Transactionally accept once, add/reactivate Manager membership, assert matching `users.emailNormalized` and no ACTIVE membership elsewhere.
- **Relevant errors:** `EMAIL_MISMATCH, ALREADY_HAS_WEDDING, INVITE_EXPIRED, INVITE_CONSUMED`.
- **Persistence:** `wedding_member_invitations, users, wedddings_memberships`.


### `PATCH /organizers/:membershipId/role`

- **Access:** Admin.
- **Request:** `{role:"ADMIN"}` + `If-Match`.
- **Success:** `200 OrganizerDTO`.
- **Server behavior:** Only ACTIVE MANAGER -> ADMIN. All Admins equal. Never accept a request that demotes Admin or changes another Admin.
- **Relevant errors:** `ADMIN_IMMUTABLE, INVALID_ROLE_CHANGE, VERSION_CONFLICT`.
- **Persistence:** `wedddings_memberships`.


### `DELETE /organizers/:membershipId`

- **Access:** Admin.
- **Request:** `If-Match`.
- **Success:** `200 {removed:true,unassignedTaskCount:number}`.
- **Server behavior:** Only remove ACTIVE MANAGER; mark REMOVED, invalidate authorization, unassign tasks, retain task content. Admin removal/demotion always forbidden.
- **Relevant errors:** `ADMIN_IMMUTABLE, NOT_FOUND, VERSION_CONFLICT`.
- **Persistence:** `wedddings_memberships, tasks, sessions`.


## 5.4 Events


### `GET /events`

- **Access:** Organizer.
- **Request:** `ListQuery + status=ACTIVE|ARCHIVED + optional from/to`.
- **Success:** `200 Page<EventDTO>`.
- **Server behavior:** Tenant filter; sort dateLocal/startTimeLocal/id; no default archived. Archived still available by filter.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `events`.


### `POST /events`

- **Access:** Organizer.
- **Request:** `EventCreate`.
- **Success:** `201 EventDTO` + `ETag`.
- **Server behavior:** Name and local date required; time, venue and coordinate pair optional. Template suggestions are client data, not a new collection.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `events`.


### `GET /events/:id`

- **Access:** Organizer.
- **Request:** ObjectId path.
- **Success:** `200 EventDTO` + `ETag`.
- **Server behavior:** Include archived event only within same tenant.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `events`.


### `PATCH /events/:id`

- **Access:** Organizer.
- **Request:** `EventPatch` + `If-Match`.
- **Success:** `200 EventDTO` + new `ETag`.
- **Server behavior:** Validate coordinates, local times and optimistic version; schedule changes recompute relevant deadlines without automatic RSVP reopening.
- **Relevant errors:** `VERSION_CONFLICT, VALIDATION_ERROR`.
- **Persistence:** `events, weddings`.


### `POST /events/:id/archive`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 EventDTO`.
- **Server behavior:** Set ARCHIVED; preserve linked task/expense/photo references; hide from active/public; recompute first/last active event dates.
- **Relevant errors:** `VERSION_CONFLICT, NOT_FOUND`.
- **Persistence:** `events, weddings`.


### `POST /events/:id/restore`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 EventDTO`.
- **Server behavior:** Set ACTIVE; restore visibility and recompute derived dates; do not reopen closed RSVP.
- **Relevant errors:** `VERSION_CONFLICT, NOT_FOUND`.
- **Persistence:** `events, weddings`.


## 5.5 Tasks


### `GET /tasks`

- **Access:** Organizer.
- **Request:** `ListQuery + status? priority? eventId? assigneeUserId?`.
- **Success:** `200 Page<TaskDTO>`.
- **Server behavior:** Tenant filter; validate referenced filter IDs; stable sorting and pagination.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `tasks`.


### `POST /tasks`

- **Access:** Organizer.
- **Request:** `TaskCreate`.
- **Success:** `201 TaskDTO` + `ETag`.
- **Server behavior:** Defaults `status:TODO`, `priority:MEDIUM`; optional single assignee must be ACTIVE member of same wedding; event must be same wedding.
- **Relevant errors:** `ASSIGNEE_NOT_MEMBER, INVALID_REFERENCE, VALIDATION_ERROR`.
- **Persistence:** `tasks, events, wedddings_memberships`.


### `GET /tasks/:id`

- **Access:** Organizer.
- **Request:** ObjectId path.
- **Success:** `200 TaskDTO` + `ETag`.
- **Server behavior:** Tenant-scoped detail.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `tasks`.


### `PATCH /tasks/:id`

- **Access:** Organizer.
- **Request:** `TaskPatch` + `If-Match`.
- **Success:** `200 TaskDTO` + new `ETag`.
- **Server behavior:** Update content/assignment/status; completedAt set or cleared server-side. Reject references to another wedding.
- **Relevant errors:** `VERSION_CONFLICT, ASSIGNEE_NOT_MEMBER, INVALID_REFERENCE`.
- **Persistence:** `tasks, events, wedddings_memberships`.


### `DELETE /tasks/:id`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 {deleted:true}`.
- **Server behavior:** Delete task within wedding. Archived-event linkage is not a reason to delete associated tasks automatically.
- **Relevant errors:** `VERSION_CONFLICT, NOT_FOUND`.
- **Persistence:** `tasks`.


## 5.6 Expenses


### `GET /expenses`

- **Access:** Organizer.
- **Request:** `ListQuery + category? eventId? vendorId?`.
- **Success:** `200 Page<ExpenseDTO>`.
- **Server behavior:** Tenant list, stable date/id ordering. No paid/budget projections.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `expenses`.


### `POST /expenses`

- **Access:** Organizer.
- **Request:** `ExpenseCreate`.
- **Success:** `201 ExpenseDTO` + `ETag`.
- **Server behavior:** Required positive integer `agreedCostPaise` (INR paise), title/category, optional same-wedding event/vendor; agreed cost only.
- **Relevant errors:** `INVALID_REFERENCE, VALIDATION_ERROR`.
- **Persistence:** `expenses, events, vendors`.


### `GET /expenses/:id`

- **Access:** Organizer.
- **Request:** ObjectId path.
- **Success:** `200 ExpenseDTO` + `ETag`.
- **Server behavior:** Tenant-scoped detail.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `expenses`.


### `PATCH /expenses/:id`

- **Access:** Organizer.
- **Request:** `ExpensePatch` + `If-Match`.
- **Success:** `200 ExpenseDTO` + new `ETag`.
- **Server behavior:** Update agreed cost and metadata with same-wedding reference checks.
- **Relevant errors:** `VERSION_CONFLICT, INVALID_REFERENCE`.
- **Persistence:** `expenses, events, vendors`.


### `DELETE /expenses/:id`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 {deleted:true}`.
- **Server behavior:** Remove only scoped expense; aggregate totals reflect deletion.
- **Relevant errors:** `VERSION_CONFLICT, NOT_FOUND`.
- **Persistence:** `expenses`.


### `GET /expenses/summary`

- **Access:** Organizer.
- **Request:** `?eventId?&groupBy=category|event|vendor`.
- **Success:** `200 ExpenseSummaryDTO`.
- **Server behavior:** MongoDB aggregation SUM agreedCostPaise scoped to wedding; avoid floating-point INR.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `expenses`.


## 5.7 Vendors


### `GET /vendors`

- **Access:** Organizer.
- **Request:** `ListQuery + category? q?`.
- **Success:** `200 Page<VendorDTO>`.
- **Server behavior:** Search saved vendors only; no external call on list.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `vendors`.


### `POST /vendors`

- **Access:** Organizer.
- **Request:** `VendorCreate`.
- **Success:** `201 VendorDTO` + `ETag`.
- **Server behavior:** Manual vendor; optional placeId and unique same-wedding eventIds; validate provider fields as permitted.
- **Relevant errors:** `INVALID_REFERENCE, VALIDATION_ERROR`.
- **Persistence:** `vendors, events`.


### `GET /vendors/:id`

- **Access:** Organizer.
- **Request:** ObjectId path.
- **Success:** `200 VendorDTO` + `ETag`.
- **Server behavior:** Tenant detail.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `vendors`.


### `PATCH /vendors/:id`

- **Access:** Organizer.
- **Request:** `VendorPatch` + `If-Match`.
- **Success:** `200 VendorDTO` + new `ETag`.
- **Server behavior:** Update contact and event references; deduplicate event IDs.
- **Relevant errors:** `VERSION_CONFLICT, INVALID_REFERENCE`.
- **Persistence:** `vendors, events`.


### `DELETE /vendors/:id`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 {deleted:true,unlinkedExpenses:number}`.
- **Server behavior:** Proposed behavior: delete saved vendor and set matching expense.vendorId=null without changing agreed-cost amounts; avoid missing expense labels by snapshot/retention strategy.
- **Relevant errors:** `VERSION_CONFLICT, NOT_FOUND, DEPENDENCY_CONFLICT`.
- **Persistence:** `vendors, expenses`.


### `GET /vendors/discover`

- **Access:** Organizer.
- **Request:** `?category=&lat=&lng=&radiusMeters=`.
- **Success:** `200 {places:DiscoveredVendorDTO[],attribution:string[]}`.
- **Server behavior:** Proxy Google Places, restrict radius/fields, server API key; include provider attribution; no persistence until POST /vendors.
- **Relevant errors:** `RATE_LIMITED, UPSTREAM_UNAVAILABLE, INVALID_LOCATION`.
- **Persistence:** `none (external Google Places)`.


## 5.8 Guests & CSV


### `GET /guests`

- **Access:** Organizer.
- **Request:** `ListQuery + rsvpStatus? invitationStatus? q?`.
- **Success:** `200 Page<GuestDTO>`.
- **Server behavior:** Tenant-only active guests by default; no raw token; search normalized name/email.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `guests`.


### `POST /guests`

- **Access:** Organizer.
- **Request:** `GuestCreate`.
- **Success:** `201 GuestDTO` + `ETag`.
- **Server behavior:** Transaction guards wedding invitedPeopleCount + 1 + companionsAllowed <=1000, inserts ACTIVE guest; normalized email unique among active guests. Invitation stays NOT_SENT.
- **Relevant errors:** `GUEST_CAPACITY_EXCEEDED, DUPLICATE_GUEST_EMAIL, VALIDATION_ERROR`.
- **Persistence:** `guests, weddings`.


### `GET /guests/summary`

- **Access:** Organizer.
- **Request:** No body.
- **Success:** `200 GuestSummaryDTO`.
- **Server behavior:** Guest records; invitedPeopleCount inclusive companions; accepted/declined/pending; actual confirmed attendeeCount sum.
- **Relevant errors:** `NO_ACTIVE_WEDDING`.
- **Persistence:** `guests, weddings`.


### `GET /guests/:id`

- **Access:** Organizer.
- **Request:** ObjectId path.
- **Success:** `200 GuestDTO` + `ETag`.
- **Server behavior:** Tenant-specific guest detail; never include HMAC token as stored field.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `guests`.


### `PATCH /guests/:id`

- **Access:** Organizer.
- **Request:** `GuestPatch` + `If-Match`.
- **Success:** `200 GuestDTO` + new `ETag`.
- **Server behavior:** Adjust guest capacity atomically, unique email, maintain confirmed <= new allowance; reject lower capacity without matching attendance correction.
- **Relevant errors:** `GUEST_CAPACITY_EXCEEDED, ATTENDANCE_EXCEEDS_ALLOWANCE, VERSION_CONFLICT`.
- **Persistence:** `guests, weddings`.


### `DELETE /guests/:id`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 {removed:true,capacityReleased:number}`.
- **Server behavior:** Soft-remove guest; release invited capacity, invalidate invitation, cancel queued email jobs where possible; preserve historical record in same collection.
- **Relevant errors:** `VERSION_CONFLICT, NOT_FOUND`.
- **Persistence:** `guests, weddings, email_jobs`.


### `PATCH /guests/:id/rsvp`

- **Access:** Organizer.
- **Request:** `RsvpMutation` + `If-Match`.
- **Success:** `200 GuestDTO`.
- **Server behavior:** Organizer can set confirmed attendees even after guest cutoff; single household-wide RSVP.
- **Relevant errors:** `INVALID_ATTENDEE_COUNT, VERSION_CONFLICT`.
- **Persistence:** `guests`.


### `POST /guests/import/preview`

- **Access:** Organizer.
- **Request:** `CsvPreviewRequest {csvText}`.
- **Success:** `200 CsvPreviewDTO`.
- **Server behavior:** Parse exact headings `name,email,additionalGuests`; diagnose row errors, duplicate normalized emails, current-capacity impact; issue short signed previewDigest (no preview collection and no DB insert).
- **Relevant errors:** `CSV_TOO_LARGE, CSV_BAD_HEADER, CSV_DUPLICATE, VALIDATION_ERROR`.
- **Persistence:** `guests (reads), weddings (reads)`.


### `POST /guests/import`

- **Access:** Organizer.
- **Request:** `CsvCommitRequest {csvText,previewDigest,selectedRowNumbers?,importKey}`.
- **Success:** `200 CsvImportResultDTO`.
- **Server behavior:** Verify preview hash/expiry/wedding+user binding, re-parse, skip invalid/unresolved duplicates, transaction guard 1000 people, bulk insert valid rows as NOT_SENT with same importKey; safe repeat.
- **Relevant errors:** `CSV_PREVIEW_EXPIRED, CSV_CHANGED, GUEST_CAPACITY_EXCEEDED, DUPLICATE_GUEST_EMAIL`.
- **Persistence:** `guests, weddings`.


### `GET /guests/:id/invitation-link`

- **Access:** Organizer.
- **Request:** ObjectId path.
- **Success:** `200 {url:string,editableUntil:string}`.
- **Server behavior:** Derive current signed invitation token from guest ID, wedding ID/version and signing key; never store plaintext link; only return to organizer.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `guests, weddings`.


### `POST /guests/:id/invitation-link/rotate`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 {url:string,version:number,editableUntil:string}`.
- **Server behavior:** Increment invitationTokenVersion and return new URL; previously shared URL fails immediately. This does not change RSVP cutoff.
- **Relevant errors:** `VERSION_CONFLICT, NOT_FOUND`.
- **Persistence:** `guests`.


## 5.9 Guest invitations & email


### `POST /guest-invitations/send`

- **Access:** Organizer.
- **Request:** `{guestIds:ObjectId[],operationKey:string}`.
- **Success:** `202 CampaignAcceptedDTO`.
- **Server behavior:** Validate active eligible records; enqueue distinct GUEST_INVITE email_jobs, no synchronous provider call; idempotent operationKey, return queued/skipped counts.
- **Relevant errors:** `EMAIL_QUOTA_EXCEEDED, INVALID_RECIPIENTS, RSVP_CLOSED, DUPLICATE_OPERATION`.
- **Persistence:** `guests, email_jobs`.


### `POST /guest-invitations/remind`

- **Access:** Organizer.
- **Request:** `{guestIds:ObjectId[],operationKey:string}`.
- **Success:** `202 CampaignAcceptedDTO`.
- **Server behavior:** Manual only; eligible pending RSVPs/allowlist; prevent spam via cooldown/quota; never auto-generate reminder campaigns.
- **Relevant errors:** `EMAIL_QUOTA_EXCEEDED, INVALID_RECIPIENTS, RSVP_CLOSED`.
- **Persistence:** `guests, email_jobs`.


### `GET /email-campaigns`

- **Access:** Organizer.
- **Request:** `ListQuery + type?`.
- **Success:** `200 Page<CampaignSummaryDTO>`.
- **Server behavior:** Aggregate `email_jobs` by weddingId/campaignKey; no campaign collection; paginate grouped results.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `email_jobs`.


### `GET /email-campaigns/:campaignKey`

- **Access:** Organizer.
- **Request:** `?limit?&cursor?`.
- **Success:** `200 CampaignDetailDTO`.
- **Server behavior:** Aggregate job statuses and paginate per-recipient jobs. Provider accepted is SUBMITTED, not DELIVERED.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `email_jobs`.


## 5.10 Guest RSVP (private)


### `GET /invitations/:token`

- **Access:** Valid GUEST_INVITE bearer.
- **Request:** Token path only.
- **Success:** `200 GuestInvitationDTO`.
- **Server behavior:** Verify HMAC purpose/version, guest ACTIVE and wedding-local cutoff; reveal only this guest name, allowance and RSVP. Do not expose other guests.
- **Relevant errors:** `INVITATION_INVALID, INVITATION_EXPIRED, RSVP_CLOSED`.
- **Persistence:** `guests, weddings`.


### `PUT /invitations/:token/rsvp`

- **Access:** Valid GUEST_INVITE bearer.
- **Request:** `RsvpMutation`.
- **Success:** `200 RsvpDTO`.
- **Server behavior:** Before cutoff only; ACCEPTED count 1..1+N, DECLINED/PENDING count 0. Optimistic conditional update; on-screen confirmation only.
- **Relevant errors:** `INVITATION_INVALID, RSVP_CLOSED, INVALID_ATTENDEE_COUNT`.
- **Persistence:** `guests, weddings`.


## 5.11 Public website


### `GET /public/weddings/:slug`

- **Access:** Public only when PUBLISHED.
- **Request:** Current or historical slug.
- **Success:** `200 PublicWeddingDTO` or `308 Location`.
- **Server behavior:** Resolve unique weddings.slugKeys, ensure published; old slug redirects to current canonical URL; never include expenses/guests/members/private media links.
- **Relevant errors:** `NOT_FOUND`.
- **Persistence:** `weddings, events`.


### `PATCH /wedding/website`

- **Access:** Organizer.
- **Request:** `WebsitePatch` + `If-Match`.
- **Success:** `200 WebsiteDTO` + new `ETag`.
- **Server behavior:** Theme/youtubeLiveUrl/slug changes; append old/current slugs to unique `slugKeys`; updates immediately visible only if site PUBLISHED.
- **Relevant errors:** `SLUG_TAKEN, VERSION_CONFLICT, INVALID_YOUTUBE_URL`.
- **Persistence:** `weddings`.


### `POST /wedding/website/publish`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 WebsiteDTO`.
- **Server behavior:** Validate public-ready wedding title/couple/event/date fields; explicit PUBLISHED state; safe repeated publish.
- **Relevant errors:** `WEBSITE_NOT_READY, VERSION_CONFLICT`.
- **Persistence:** `weddings, events`.


### `POST /wedding/website/unpublish`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 WebsiteDTO`.
- **Server behavior:** Set DRAFT; all public slugs and redirects stop exposing data.
- **Relevant errors:** `VERSION_CONFLICT`.
- **Persistence:** `weddings`.


## 5.12 Private gallery


### `GET /gallery/:token/albums`

- **Access:** Valid wedding VIEW token.
- **Request:** No body.
- **Success:** `200 {albums:AlbumSummaryDTO[]}`.
- **Server behavior:** Derive event-based albums from READY photos in same wedding, plus General and All Photos views; no album collection.
- **Relevant errors:** `GALLERY_LINK_INVALID, GALLERY_LINK_REVOKED`.
- **Persistence:** `photos, events, weddings`.


### `GET /gallery/:token/photos`

- **Access:** Valid wedding VIEW token.
- **Request:** `ListQuery + eventId? (null for General)`.
- **Success:** `200 Page<PhotoDTO>`.
- **Server behavior:** Only READY photos, tenant scoped; no R2 objectKey or storage presigned URLs.
- **Relevant errors:** `GALLERY_LINK_INVALID, GALLERY_LINK_REVOKED, NOT_FOUND`.
- **Persistence:** `photos, weddings`.


### `POST /gallery/:token/media-grants`

- **Access:** Valid wedding VIEW token.
- **Request:** `{photoIds:ObjectId[]}`.
- **Success:** `200 {grants:MediaGrantDTO[]}`.
- **Server behavior:** Authorize each READY photo and sign short Worker delivery grant bound to wedding/photo/object/version/expiry; no cached unauthorized access.
- **Relevant errors:** `GALLERY_LINK_INVALID, INVALID_PHOTO_IDS, RATE_LIMITED`.
- **Persistence:** `photos, weddings`.


## 5.13 Photos & uploads


### `GET /photos`

- **Access:** Organizer.
- **Request:** `ListQuery + eventId? status=READY`.
- **Success:** `200 Page<PhotoDTO>`.
- **Server behavior:** Wedding gallery management view; only READY by default; include same-wedding album metadata.
- **Relevant errors:** `VALIDATION_ERROR`.
- **Persistence:** `photos`.


### `POST /photos/media-grants`

- **Access:** Organizer.
- **Request:** `{photoIds:ObjectId[]}`.
- **Success:** `200 {grants:MediaGrantDTO[]}`.
- **Server behavior:** Session-authorized equivalent of guest gallery grants. Worker media delivery still checks signed grant.
- **Relevant errors:** `INVALID_PHOTO_IDS, RATE_LIMITED`.
- **Persistence:** `photos, weddings`.


### `POST /photos/upload-intents`

- **Access:** Organizer session or valid wedding UPLOAD bearer.
- **Request:** `UploadIntentRequest {files:[{uploadRequestKey,filename,mimeType,sizeBytes,eventId?}]}`.
- **Success:** `201 {results:UploadReservationDTO[]}`.
- **Server behavior:** For each file atomically reserve quota, insert RESERVED photo, issue short-lived R2 PUT URL; permit per-file errors. JPEG/PNG/WebP, max 15 MB; no transformation or guest approval.
- **Relevant errors:** `UPLOAD_TOO_LARGE, PHOTO_QUOTA_EXCEEDED, INVALID_FILE_TYPE, UPLOAD_LINK_REVOKED`.
- **Persistence:** `photos, weddings`.


### `POST /photos/upload-intents/:id/complete`

- **Access:** Same initiating organizer or same still-valid UPLOAD bearer.
- **Request:** No body; reservation ID.
- **Success:** `200 PhotoDTO`.
- **Server behavior:** R2 HEAD plus limited signature check; conditional RESERVED -> READY with used/reserved byte transfer. Duplicate completion idempotent; revoke upload link before completion causes rejection/cleanup.
- **Relevant errors:** `UPLOAD_NOT_FOUND, UPLOAD_EXPIRED, FILE_MISMATCH, PHOTO_QUOTA_EXCEEDED`.
- **Persistence:** `photos, weddings`.


### `DELETE /photos/:id`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `202 {status:"DELETING"}`.
- **Server behavior:** Immediately exclude from gallery and invalidate new grants; delete R2 asynchronously/retry; release used bytes only when remote deletion verified.
- **Relevant errors:** `NOT_FOUND, VERSION_CONFLICT`.
- **Persistence:** `photos, weddings`.


## 5.14 Sharing links


### `GET /wedding/media-links`

- **Access:** Organizer.
- **Request:** No body.
- **Success:** `200 MediaLinksDTO`.
- **Server behavior:** Derive current private VIEW/UPLOAD URLs (and QR payload) from weddings.galleryLinks versions; only organizer sees both.
- **Relevant errors:** `NO_ACTIVE_WEDDING`.
- **Persistence:** `weddings`.


### `PATCH /wedding/media-links`

- **Access:** Organizer.
- **Request:** `{viewEnabled?,uploadEnabled?}` + `If-Match`.
- **Success:** `200 MediaLinksDTO`.
- **Server behavior:** Enable/disable two independent sharing scopes; no token expiry; disable immediately invalidates new access.
- **Relevant errors:** `VERSION_CONFLICT, VALIDATION_ERROR`.
- **Persistence:** `weddings`.


### `POST /wedding/gallery-link/rotate`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 {url:string,version:number}`.
- **Server behavior:** Increment VIEW token version, revoking old view URL without affecting UPLOAD URL.
- **Relevant errors:** `VERSION_CONFLICT`.
- **Persistence:** `weddings`.


### `POST /wedding/upload-link/rotate`

- **Access:** Organizer.
- **Request:** `If-Match`.
- **Success:** `200 {url:string,version:number}`.
- **Server behavior:** Increment UPLOAD version; printed old QR and outstanding upload authorization become invalid (subject to R2 presign expiry).
- **Relevant errors:** `VERSION_CONFLICT`.
- **Persistence:** `weddings`.


## 5.15 Internal & provider


### `GET /api/internal/cron/dispatch-emails`

- **Access:** `Authorization: Bearer CRON_SECRET`.
- **Request:** No body.
- **Success:** `200 {claimed,batches,submitted,retried,uncertain}`.
- **Server behavior:** Vercel Cron, multiple immutable ~20-message Resend batches per run; claim leases in email_jobs; retries/backoff; no further collections.
- **Relevant errors:** `UNAUTHENTICATED, SERVICE_UNAVAILABLE`.
- **Persistence:** `email_jobs`.


### `GET /api/internal/cron/daily-maintenance`

- **Access:** `Authorization: Bearer CRON_SECRET`.
- **Request:** No body.
- **Success:** `200 {reservationsExpired,photosDeleted,noticesQueued}`.
- **Server behavior:** Release abandoned RESERVED photos/quota, retention warnings, resumable remote deletions, reconcile counters. Idempotent; bounded per run.
- **Relevant errors:** `UNAUTHENTICATED, SERVICE_UNAVAILABLE`.
- **Persistence:** `photos, weddings, email_jobs`.


### `POST /api/webhooks/resend`

- **Access:** Verified Resend signed webhook.
- **Request:** Raw body + provider signature headers.
- **Success:** `200 {acknowledged:true}`.
- **Server behavior:** Verify signature/timestamp against raw body; locate message in email_jobs, apply monotonic delivery state, dedupe bounded event IDs; no events collection.
- **Relevant errors:** `INVALID_SIGNATURE, VALIDATION_ERROR`.
- **Persistence:** `email_jobs`.


# 6. Worked HTTP / JSON Contract Examples

These examples illustrate schemas, not real users or secrets. The `Set-Cookie`, `If-Match` and `Authorization` values shown are placeholders and must never be copied into source code.

## 6.1 Register and create a wedding

```http
POST /api/v1/auth/register
Content-Type: application/json

{"name":"Ananya Sharma","email":"Ananya.Sharma@Example.com","password":"<strong random password>"}
```

```json
{
  "data": {"user":{"id":"507f191e810c19729de860ea","name":"Ananya Sharma","email":"Ananya.Sharma@Example.com"},"membership":null,"wedding":null},
  "meta":{"requestId":"req_registration_01"}
}
```

**DB requirement:** `users.email = "Ananya.Sharma@Example.com"`, `users.emailNormalized = "ananya.sharma@example.com"`; only normalized value receives unique index. The API has no property named `emailNormalized` in the registration request or public current-user response.

```http
POST /api/v1/weddings
Content-Type: application/json
Idempotency-Key: create-wedding-req-001
X-CSRF-Token: <session-bound csrf token>

{"title":"Ananya & Rohan's Wedding","coupleNames":{"partner1":"Ananya","partner2":"Rohan"},"mainWeddingDate":"2027-02-12","timeZone":"Asia/Kolkata","city":"Jaipur"}
```

```json
{
  "data":{"id":"507f1f77bcf86cd799439011","title":"Ananya & Rohan's Wedding","slug":"ananya-rohan","websiteStatus":"DRAFT","invitedPeopleCount":0,"guestCapacityLimit":1000,"storageUsedBytes":0,"storageReservedBytes":0,"storageQuotaBytes":10737418240,"version":0},
  "meta":{"requestId":"req_wedding_01"}
}
```

The wedding creation response abbreviates other `WeddingDTO` fields solely for readability; implementation must return all required DTO fields. Atomicity spans `weddings` and `wedddings_memberships` only.

## 6.2 Create an event

```http
POST /api/v1/events
Content-Type: application/json
X-CSRF-Token: <session-bound csrf token>

{"name":"Mehendi","dateLocal":"2027-02-10","startTimeLocal":"16:30","venueName":"Family Garden","location":{"latitude":26.9124,"longitude":75.7873}}
```

```json
{
  "data":{"id":"507f1f77bcf86cd799439012","name":"Mehendi","dateLocal":"2027-02-10","startTimeLocal":"16:30","status":"ACTIVE","version":0},
  "meta":{"requestId":"req_event_01"}
}
```

## 6.3 Import guests, select valid rows and enforce capacity

```http
POST /api/v1/guests/import/preview
Content-Type: application/json

{"csvText":"name,email,additionalGuests\nRahul,rahul@example.com,2\nMeera,meera@example.com,0"}
```

```json
{
  "data":{"previewDigest":"<signed preview proof>","expiresAt":"2026-12-24T10:15:00.000Z","summary":{"validRows":2,"invalidRows":0,"duplicateRows":0,"newCapacity":4,"capacityRemaining":996},"rows":[{"rowNumber":2,"name":"Rahul","email":"rahul@example.com","additionalGuests":2,"valid":true,"errors":[]},{"rowNumber":3,"name":"Meera","email":"meera@example.com","additionalGuests":0,"valid":true,"errors":[]}]},
  "meta":{"requestId":"req_csv_01"}
}
```

Commit repeats the identical `csvText` with `{previewDigest,importKey,selectedRowNumbers:[2,3]}`. It revalidates duplicates and remaining guest capacity **inside a transaction**. Two simultaneous imports cannot take total invited capacity past 1,000. A partial import reports skipped rows and does not send email automatically.

## 6.4 RSVP (guest link)

```http
PUT /api/v1/invitations/<opaque guest token>/rsvp
Content-Type: application/json

{"status":"ACCEPTED","attendeeCount":3}
```

```json
{
  "data":{"status":"ACCEPTED","attendeeCount":3,"editableUntil":"2027-02-03T18:30:00.000Z"},
  "meta":{"requestId":"req_rsvp_01"}
}
```

`editableUntil` is the UTC instant corresponding to the wedding-local cutoff (example only); server computes it from active events and `weddings.timeZone`, never a browser clock. A guest can confirm fewer than permitted but never more. Once closed, guest GET and PUT return an expired-link response without private invitation details. Organizer `PATCH /guests/:id/rsvp` continues to work.

## 6.5 Start a photo upload (R2 presigned PUT)

```http
POST /api/v1/photos/upload-intents
Authorization: Bearer <wedding-wide UPLOAD token>
Content-Type: application/json

{"files":[{"uploadRequestKey":"wedding24-photo-001","filename":"mehendi.jpg","mimeType":"image/jpeg","sizeBytes":4532112,"eventId":"507f1f77bcf86cd799439012"}]}
```

```json
{
  "data":{"results":[{"photoId":"507f1f77bcf86cd799439013","uploadRequestKey":"wedding24-photo-001","method":"PUT","url":"<short-lived R2 presigned URL>","headers":{"Content-Type":"image/jpeg"},"expiresAt":"2026-12-24T10:10:00.000Z","status":"RESERVED"}]},
  "meta":{"requestId":"req_upload_01"}
}
```

The browser performs the PUT **directly to R2**, then calls `POST /photos/upload-intents/:id/complete`. The API verifies the stored object and atomically converts RESERVED→READY, transferring bytes from wedding reserved to used. A VIEW link cannot create uploads. Guest photos require no manual approval and are not transformed.

## 6.6 Start and inspect an invitation campaign

```http
POST /api/v1/guest-invitations/send
Content-Type: application/json
Idempotency-Key: guest-send-2027-001

{"guestIds":["507f1f77bcf86cd799439014","507f1f77bcf86cd799439015"],"operationKey":"guest-send-2027-001"}
```

```json
{
  "data":{"campaignKey":"cmp_2027_001","queuedCount":2,"skippedCount":0},
  "meta":{"requestId":"req_campaign_01"}
}
```

Queueing is `202 Accepted`, not proof of sending. A subsequent `GET /email-campaigns/cmp_2027_001` aggregates `email_jobs` into PENDING/LEASED/SUBMITTED/DELIVERED/FAILED/etc. The background scheduler may process several 20-recipient Resend batches per invocation.

## 6.7 Version conflict

```http
PATCH /api/v1/tasks/507f1f77bcf86cd799439016
If-Match: "v2"
Content-Type: application/json

{"status":"COMPLETED"}
```

```json
{
  "error":{"code":"VERSION_CONFLICT","message":"This record changed since you last loaded it.","details":[]},
  "meta":{"requestId":"req_version_01"}
}
```

When the stored version is now 3, return `409`. Do not silently overwrite another organizer's edit.


# 7. State Machines and Transaction Boundaries

## 7.1 Actor/account states

- **User:** ACTIVE or DISABLED; session allowed only for ACTIVE user; membership may be absent until onboarding.
- **Membership:** ACTIVE MANAGER may promote to ACTIVE ADMIN, or be REMOVED by an Admin. No ADMIN demotion/removal endpoint exists; do not accept `role:MANAGER` in role changes.
- **Manager invitation:** PENDING → ACCEPTED or REVOKED. Validity also requires first `sentAt`, `expiresAt=sentAt+7days`, signed token version and matching email. Queued/sent job failure must not start expiry too early.
- **Guest:** ACTIVE or REMOVED; removed releases capacity and invalidates invitation. RSVP PENDING, ACCEPTED or DECLINED (organizer can reset PENDING).

## 7.2 Email job state

```mermaid
flowchart LR
  A[PENDING] --> P[PREPARED]
  P --> L[LEASED]
  L --> S[SUBMITTED]
  S --> D[DELIVERED]
  S --> B[BOUNCED / COMPLAINED]
  L --> R[RETRY_WAIT]
  R --> L
  L --> U[UNCERTAIN]
  R --> F[FAILED]
  P --> X[CANCELLED]
```

**Batch invariant:** each `email_jobs` document has stable unique `jobKey`; group immutable prepared payloads of ~20 under the same `batch.key`, `batch.ordinal`, `.size` and `.payloadDigest`. Atomic leases prevent overlapping Cron runs from claiming the same jobs. The Resend provider call occurs **outside** the Mongo transaction. A network-ambiguous send beyond the provider's idempotency window becomes `UNCERTAIN`, not blindly re-sent. Provider webhooks update job state monotonically; a bounded replay-ID list lives in each job.

## 7.3 Critical consistency table

| Operation | Collections / consistency strategy | Required outcomes |
|---|---|---|
| Create wedding | Transaction: `weddings` + `wedddings_memberships` | Exactly one ACTIVE wedding membership for creator; first role ADMIN. |
| Accept organizer invitation | Transaction: `wedding_member_invitations` + `wedddings_memberships` | One-use token, correct email, no second active wedding. |
| Remove Manager | Controlled membership/status change + tenant-scoped task unassignment + session revocation | Manager has no access immediately; tasks retained/unassigned; recover partial failure. |
| Guest create/edit/remove | Transaction: `guests` + guarded `weddings.invitedPeopleCount` | `sum(1 + companionsAllowed for ACTIVE guests)` ≤ 1,000. |
| CSV import | Revalidate, transaction/controlled chunks + `importKey` | Duplicate emails resolved/skipped; capacity guarded; idempotent confirmations. |
| RSVP edit | Scoped conditional update of `guests`; cutoff check of `weddings` | Household count in permitted range; after cutoff only organizer endpoint works. |
| Photo reservation | Transaction: `photos.RESERVED` + increase wedding reserved bytes | `used + reserved + new <= quota`; unique `uploadRequestKey`. |
| Photo finalization | R2 verify then transaction: `photos.READY` + reserved→used byte transfer | No phantom READY image, no double charge. |
| Photo delete | READY→DELETING hides photo; async R2 deletion then DELETED + counter decrement | No future grants for deleted object; retries safe. |
| Slug edit | Atomic `weddings.slug` + append to `slugKeys` under unique multikey index | Old slugs redirect; no other wedding can claim them. |
| Rotate media link | Atomic increment of `weddings.galleryLinks.<scope>.version` | Old tokens revoked immediately at API; Worker grants short-lived. |
| Queue campaign | `email_jobs` unique job keys + campaignKey; no campaigns collection | Repeated operation does not double queue recipients. |

## 7.4 RSVP cutoff algorithm

1. Determine earliest `events.dateLocal` among ACTIVE events for the wedding; if none, use `weddings.mainWeddingDate`.
2. Interpret the cutoff as the start of the day **seven local calendar days before** that date in `weddings.timeZone`; compute UTC instant to return to API clients.
3. On every guest access check, deny if the current instant is past the cutoff **or** `weddings.rsvpClosedAt` has already been set.
4. Event edits/archiving/restore recompute schedules atomically where possible; the first time RSVP closes, persist `rsvpClosedAt` and do not silently reopen on event reschedule.
5. All guest invitation links close together, even when a guest was added late. Organizer attendance edits remain permitted.

This makes expiration an authorization rule, **not** a Mongo TTL job. The token is not deleted merely because its usable period ended.

## 7.5 Upload and media grants

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Next.js API
  participant M as MongoDB
  participant R as Cloudflare R2
  participant W as Worker CDN
  B->>A: POST upload-intents + organizer session / UPLOAD token
  A->>M: reserve bytes and create photos.RESERVED
  A-->>B: presigned PUT URL + photoId
  B->>R: PUT original file
  B->>A: POST upload-intents/:id/complete
  A->>R: HEAD and verify signature/size
  A->>M: photos.READY and reservedBytes -> usedBytes
  B->>A: POST media-grants + VIEW token/session
  A-->>B: short-lived authorized Worker URL
  B->>W: GET signed grant
  W->>W: verify signature and scope BEFORE cache
  W->>R: fetch private object on miss
  W-->>B: authorized image
```

No thumbnail/image-processing pipeline; no public R2 bucket; no guest approval. A share link may remain non-expiring while media grants are short-lived. All counters and cleanup are stored only in `weddings`/`photos`.


# 8. Security, Abuse and Privacy Requirements

| Surface | Requirements |
|---|---|
| Auth / passwords | Argon2id; compare credential failures without account enumeration; 30-day max session; hash cookie token in `sessions`; revoke on password reset; bounded rate limits. |
| Session / CSRF | `Secure; HttpOnly; SameSite=Lax`; session-bound anti-CSRF on cookie-auth mutations; Origin validation; explicit cookie path; strict no-store. |
| Tenant | Every query/mutation checks server-derived wedding ID including aggregation, `populate`, reference validation, file intents and email jobs. Foreign IDs return 404. |
| Guest tokens | High entropy signed purpose/wedding/guest/version; verify expiry/status/cutoff; no route tokens or private URLs in logs. |
| Gallery tokens | Distinct VIEW and UPLOAD scopes, versioned on wedding, no automatic expiry, manually revocable; never elevate to organizer role. |
| Photo CDN | Worker verifies short signed grants before cache; R2 private; only READY objects; do not expose objectKey. Signed grants may remain briefly usable after token rotation until grant TTL; keep TTL short and purge if urgent. |
| Uploads | Verify actual content signature and size; whitelist MIME; limit each photo and wedding quota; reservation expiry and R2 orphan cleanup; privacy notice because untransformed EXIF may remain. |
| Email | Resend domain configuration, email provider limits, capped retry/backoff, dedup batch payload, verified webhooks; no automatic RSVP reminder campaign. |
| CSV | Limit bytes/rows, parse CSV safely, strip formula-leading output from error exports if offered, never trust import previews at commit, no plaintext CSV logs. |
| Public site | Only allowlist public wedding fields; DRAFT returns 404. YouTube embed allowlist, no private guest/expense/media fields. |
| Observability | requestId, route template, wedding ID where safe; never passwords, hashes, bearer tokens, raw cookie, presigned URLs, full guest CSV or webhook body. |
| Rate limits | WAF/Worker edge plus **bounded counters in existing users/weddings/guests**. No new `rateLimitCounters` collection. |

**Provider notes:** `POST /api/webhooks/resend` reads raw bytes prior to signature verification. `GET /api/internal/cron/*` checks `Authorization: Bearer CRON_SECRET`, rejects missing/invalid secret and uses time-bounded work loops. Provider HTTP acceptance is not recipient delivery.

**No global email verification:** Registration is immediate. Member invitation acceptance must prove access to the invited mailbox through the invitation token, not merely a newly registered account claiming the same address. An attacker pre-registering an unowned email must not gain the Manager role. If an email already has an unverified account, use secure email-based account recovery/claim before attaching the membership; test this explicitly.


# 9. API Integration and Acceptance Test Matrix

| Area | Minimum contract tests |
|---|---|
| Authentication | Original-case email saved; normalized unique lookup; wrong login; 30-day expiry; password reset one-use; authVersion invalidates old sessions; CSRF. |
| Wedding | No second ACTIVE wedding for same account; slug collisions/old-slug redirect; no auto-publish; proper 409 on version conflict. |
| Roles | Manager cannot invite; Admin promotes Manager; every Admin demotion/removal path forbidden; Manager removal unassigns only same-wedding tasks. |
| Events | Date/time and GPS validation; archive/restore; website public projection; RSVP cutoff never silently reopens. |
| Tasks/expenses/vendors | Same-wedding reference checks; one task assignee; Medium default; positive agreedCostPaise; delete/link behaviors. |
| Guests | +N capacity concurrency; normalized guest-email dedupe; guest link rotate; accepted attendeeCount bounded; strict cutoff; organizer manual after cutoff. |
| CSV | Wrong headers, bad encoding, duplicates within CSV and DB, selected valid rows, invalid rows skipped, preview expiry/tamper, atomic cap and replay. |
| Email | Manual reminders only; 1,000 person campaign; multiple ~20 batches per Cron; overlapping Cron leases; provider uncertain responses; webhook replay/out-of-order. |
| Gallery / Worker | VIEW cannot upload, UPLOAD cannot view; rotated token rejects; non-READY photos hidden; forged media grant rejected before cache. |
| R2 | Wrong MIME/signature, oversize, interrupted PUT, complete twice, upload link rotated mid-flight, quota race, orphan cleanup and private R2 enforcement. |
| Multi-tenancy | Probe every GET/PATCH/DELETE/list/reference with foreign wedding IDs, nested references, aggregation, upload reservation and webhook provider IDs. |
| Ops / deployment | Secret missing fails closed; staging cannot send live emails; bounded Cron timeout; maintenance resumable; no 14th app-managed collection created. |

### Suggested engineering contract artifacts (generated from this document)

1. `src/lib/api/contracts/*.ts`: Zod input and response schemas, shared identifiers/enums, HTTP error discriminated union.
2. `src/modules/*/api.ts`: thin controller functions delegating to services and scoped repositories.
3. `src/app/api/v1/**/route.ts`: method-specific route handlers, each exports `runtime='nodejs'` where necessary.
4. `openapi/make-my-marriage-v1.yaml`: generated/checked OpenAPI 3.1 spec from the Zod contracts.
5. `tests/contracts/*.test.ts`: test code/status/headers/schema and security on every endpoint.
6. `tests/integration/*.test.ts`: MongoDB transactions, unique indexes and two-wedding isolation, plus Resend/R2/Worker mocks.

Implementation must not create a DB collection solely to satisfy a test framework, job lock, preview token or campaign index. If automated tools create ephemeral MongoDB support collections implicitly, account for this in **test infrastructure**, not V1 application persistence.


# 10. Proposed API-Level Defaults to Confirm During Implementation

These are **not new product requirements**; they refine the approved architecture into testable wire contracts.

| Detail | Proposed default / rationale |
|---|---|
| Password length | 12–128 characters; bcrypt-style truncation not applicable to Argon2id, but validate responsibly. |
| Pagination | 25/page, max 100, signed scoped cursor. |
| JSON payload max | 256 KiB for normal requests; CSV JSON input separately ≤256 KiB and 2,000 rows. |
| File max byte unit | 15 × 1,048,576 bytes (15 MiB) for UI label “15 MB”; align user-facing unit and configured limit. |
| Wedding storage max byte unit | 10 × 1,073,741,824 bytes (10 GiB); align user-facing “10 GB” wording. |
| RSVP cutoff instant | Midnight wedding-local date, seven days before first ACTIVE event. |
| CSV preview proof | 15 minutes HMAC-signed stateless digest, binds wedding/user/content/version. |
| ETag discipline | `ETag: "vN"`, `If-Match` required for updates/deletes, 409 conflict; 428 missing. |
| Guest link invalidation | Purpose-bound HMAC version checked against `guests` and `weddings` live state. |
| Photo grant duration | 60–120 seconds depending CDN latency; never unlimited. |
| Vercel Cron | Frequent Pro-compatible UTC dispatch; one run processes multiple 20-email batches subject to time/rate budgets. |
| Retention notice | Proposed 30 days before two years after last ACTIVE wedding event. |
| Member pre-registration | Invited mailbox proof and/or recovery before joining; avoid account-preclaim privilege escalation. |
| Vendor deletion | Remove saved vendor while preserving expense agreed cost; either snapshot vendor label or reject deletion when links cannot be preserved. |

**Documentation governance:** User-approved product scope and the 13-collection DB boundary take precedence over a convenient API implementation shortcut. Any new endpoint with a new side effect must receive a contract entry, tests and authorization review. Any proposed new MongoDB collection requires explicit approval before migration.


# 11. Official Implementation References

- Next.js Route Handlers: https://nextjs.org/docs/app/getting-started/route-handlers
- Next.js route handler file conventions: https://nextjs.org/docs/app/api-reference/file-conventions/route
- Next.js cookies: https://nextjs.org/docs/app/api-reference/functions/cookies
- MongoDB transactions: https://www.mongodb.com/docs/manual/core/transactions/
- Resend batch idempotency: https://resend.com/changelog/batch-idempotency-keys
- Vercel Cron Jobs documentation: https://vercel.com/docs/schedules/cron-jobs
- Cloudflare R2 presigned URLs: https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- Cloudflare Workers Cache API: https://developers.cloudflare.com/workers/runtime-apis/cache/

**Release gate:** Implement API route/service tests against the agreed thirteen collections and verify API response contracts, security, concurrency and production provider behavior on staging. Do not treat documentation alone as proof of deployment correctness.
