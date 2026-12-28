# MAKE MY MARRIAGE
## Database Design Document — V1

**Version:** 1.2 · **Revised:** 23 December 2026  
**Status:** Approved collection boundary; implementation-level fields and indexes proposed for engineering validation  
**Database:** MongoDB Atlas · Mongoose · TypeScript · Next.js  
**Supersedes:** Database Design Document v1.0 collection catalog  
**Sources:** Approved Make My Marriage V1 PRD, SDD v1.0, and the user's explicit thirteen-collection instruction.

> **Non-negotiable database scope:** The application will create **exactly the thirteen MongoDB collections in Section 1**. Embedded subdocuments, arrays, MongoDB indexes, and files held in Cloudflare R2 do **not** count as additional MongoDB collections. Any feature requiring a new application-managed collection must be redesigned within these thirteen or submitted as an explicit scope change.

---

# 1. Final Collection Inventory

| # | Collection name — exact | Main responsibility |
|---:|---|---|
| 1 | `users` | Registered organizer identities and password hashes. |
| 2 | `sessions` | Revocable login sessions. |
| 3 | `password_reset_tokens` | One-use password recovery credentials. |
| 4 | `weddings` | Wedding settings, publication, slug history, link versions, quotas, retention and counters. |
| 5 | `wedddings_memberships` | Active/historical user membership and Admin/Manager role. |
| 6 | `wedding_member_invitations` | Email-bound invitations for Managers to join a wedding. |
| 7 | `events` | Wedding functions, dates and venues; archival. |
| 8 | `tasks` | Organizer tasks and assignment. |
| 9 | `vendors` | Wedding-specific saved vendor details. |
| 10 | `guests` | Primary invitation/household, +N allowance, unique invitation token version and RSVP. |
| 11 | `expenses` | Agreed service costs only. |
| 12 | `photos` | R2 photo metadata, in-progress upload reservations and lifecycle. |
| 13 | `email_jobs` | Durable per-recipient email outbox, batching, retry, webhook state and campaign correlation. |

**Naming note:** `wedddings_memberships` deliberately retains the exact spelling supplied for the collection. Mongoose models must set explicit collection names to prevent implicit pluralization or accidental spelling corrections. Changing this spelling later requires a controlled migration.

**Source alignment:** The older SDD and database-design v1.0 contained a broader list of persistence models. **This thirteen-collection inventory supersedes those lists**; follow this document for MongoDB implementation, and synchronize the SDD's outdated collection sections when it is next revised.

## 1.1 Where the removed models' responsibilities now live

| Capability | Storage in the approved collections |
|---|---|
| Website slug current value + redirects | `weddings.slug` + `weddings.slugKeys[]` (global unique multikey index). |
| User-to-wedding role | `wedddings_memberships`, not fields on `users`. |
| RSVP and invitation lifecycle | Embedded in each `guests` document. |
| Albums / All Photos | Event-based gallery grouping via `photos.eventId`; All Photos is a query, not stored duplication. |
| Wedding-wide gallery-view/upload links | `weddings.galleryLinks` versions and flags, with HMAC-signed share tokens. |
| Upload intents / storage reservations | `photos` in `RESERVED` state plus atomic byte counters in `weddings`. |
| Email campaigns | Shared `campaignKey` and `campaignMeta` embedded into recipient `email_jobs`. |
| Email batches | Immutable `batch` fields on the grouped `email_jobs` documents. |
| Email delivery events | Latest provider state, bounded recent event IDs and timestamps on `email_jobs`. |
| Endpoint idempotency | Unique operation keys on target records/jobs; natural keys and transactional conflict detection. |
| Rate-limit counters | Vercel/Cloudflare edge controls plus **bounded per-entity counters** in `users`, `weddings`, or `guests` where needed. No unlimited IP-key counter storage in MongoDB. |

**Important trade-off:** Eliminating a general-purpose deduplication/event/rate-limit data store makes the above strategies more application-specific. Request deduplication, provider retry windows, and anonymous abuse controls need explicit tests. This is manageable at the stated V1 launch scale, but not equivalent to an arbitrary-volume audit/event-history service.

# 2. Modeling Rules and Relationships

## 2.1 Types and conventions

| Rule | Database contract |
|---|---|
| `_id` | MongoDB `ObjectId` for all documents; REST serializes as string. |
| Tenant | Required `weddingId: ObjectId` on all wedding-owned documents except the tenant root `weddings`; `email_jobs` may have `weddingId: null` for account password resets. |
| References | Logical `ObjectId` references; application verifies the referenced record belongs to the *same* wedding. |
| Date/time | UTC BSON `Date` for instants; `YYYY-MM-DD` for event/wedding local dates plus an IANA `timeZone` on wedding. |
| Money | Positive safe-integer `agreedCostPaise` (INR paise); no installments or payment history. |
| Counters | Nonnegative safe integers; guarded atomic increments, never read-then-write without a concurrency check. |
| Validation | Zod at API boundary; Mongoose strict schema, enums and index constraints; validated server-built update documents only. |
| Concurrency | `__v` plus conditional write/version checks; `409 CONFLICT` for stale updates. |
| Audit basics | `createdAt`, `updatedAt`, and `createdByUserId` where useful; not a general-purpose event log. |
| Sensitive values | Hash session bearer tokens; do not persist raw passwords or unrestricted guest/share URLs. |
| Collection names | Exact explicit third argument to `mongoose.model()`; never rely on default naming. |

**One account / one wedding:** Only one **active** wedding membership per user. A removed membership may be retained for provenance; user reuse is subject to an explicit join flow and cannot yield two active weddings. An organizer's wedding is resolved through active membership, **not** a client-supplied `weddingId` or a duplicated field on `users`.

## 2.2 Relationship diagram

```mermaid
flowchart LR
  U[users] -->|userId| S[sessions]
  U -->|userId| P[password_reset_tokens]
  U -->|userId| M[wedddings_memberships]
  W[weddings] -->|weddingId| M
  W -->|weddingId| MI[wedding_member_invitations]
  W -->|weddingId| E[events]
  W -->|weddingId| T[tasks]
  W -->|weddingId| V[vendors]
  W -->|weddingId| G[guests]
  W -->|weddingId| X[expenses]
  W -->|weddingId| PH[photos]
  W -->|weddingId| J[email_jobs]
  T -.->|optional eventId| E
  T -.->|optional assignee membership| M
  X -.->|optional eventId| E
  X -.->|optional vendorId| V
  PH -.->|optional eventId| E
  J -.->|recipientRef| G
  J -.->|recipientRef| MI
```

**Cardinality:** A wedding has many memberships, events, tasks, saved vendors, guests, expenses, photos and email jobs; a user has at most one active membership and may have multiple sessions. `guests` contains a complete household RSVP rather than a separate row for each accompanying person. An event is a photo-gallery grouping; a wedding-wide All Photos feed reads all `READY` photos.

# 3. Collection Field Dictionary

The tables below list the business/security fields. Unless indicated otherwise, persistent documents also have `_id`, `createdAt`, `updatedAt`, and `__v`. Names are recommended Mongoose paths; exact API DTO names will be separately specified.

## 3.1 `users`

**Purpose:** One organizer login identity, independent of wedding membership.

| Field | Type | Rules |
|---|---|---|
| `name` | String | Required, trimmed, 1–120 characters. |
| `email` | String | Required; original user-entered email, trimmed at the edges while preserving letter casing. Use for display and email delivery; do not use as the account lookup/unique key. |
| `emailNormalized` | String | Required; server-derived `email.trim().toLowerCase()`, globally unique. Use for login, account lookup and duplicate detection; change flow deferred. |
| `passwordHash` | String | Argon2id encoded hash; `select: false`, never serialized. |
| `status` | `ACTIVE / DISABLED` | Default `ACTIVE`; disabled users cannot authenticate. |
| `passwordChangedAt` | Date or null | Used for invalidating older sessions. |
| `authVersion` | Int | Starts at 1; increment after security-wide session revocation. |
| `securityLimits` | Embedded bounded object | Optional password-recovery/login throttling counters by rolling window; no unbounded per-IP arrays. |

**Indexes:** unique `{ emailNormalized: 1 }`; optional `{ status: 1 }` only for actual administrative queries. Do not store the authoritative `weddingId`/`role` here; `wedddings_memberships` owns those.

**Email consistency invariant:** API accepts `email` only. On registration (and any future email-change flow), trim the submitted email, persist it as `email`, derive `emailNormalized = email.trim().toLowerCase()` on the server, validate both, and write them together. Never trust a client-supplied `emailNormalized`. Case variations of the same address must conflict on the unique normalized index. Do not strip dots or plus tags, because such provider-specific transformations are not universally valid.

## 3.2 `sessions`

**Purpose:** Server-backed organizer login sessions, distinct from guest invitation links.

| Field | Type | Rules |
|---|---|---|
| `userId` | ObjectId | Required reference to `users`. |
| `tokenHash` | String | Unique hash/HMAC of a cryptographically random cookie token. |
| `issuedAt` | Date | Required UTC. |
| `expiresAt` | Date | Required; up to 30 days after issuance. |
| `revokedAt` | Date or null | Logout, account recovery or forced revocation. |
| `lastSeenAt` | Date or null | Update periodically, not every request. |
| `authVersionAtIssue` | Int | Must match current `users.authVersion`. |

**Indexes:** unique `{ tokenHash: 1 }`; `{ userId: 1, revokedAt: 1 }`; TTL `{ expiresAt: 1 }` with `expireAfterSeconds: 0`.

**Guard:** Application checks `expiresAt > now`, `revokedAt == null`, active user and active membership where required. MongoDB TTL deletion timing is never the security boundary.

## 3.3 `password_reset_tokens`

**Purpose:** Single-use password-reset records with short expiry.

| Field | Type | Rules |
|---|---|---|
| `userId` | ObjectId | Required target user. |
| `signingKeyId` | String | Which configured server signing key verifies the link. |
| `expiresAt` | Date | Proposed 30-minute expiry, enforced on reads. |
| `usedAt` | Date or null | Set atomically on successful reset. |
| `revokedAt` | Date or null | Optional invalidation of previously requested reset. |
| `requestedAt` | Date | Request creation time. |

**Token strategy:** Generate a high-entropy HMAC signature over `{tokenId, userId, expiresAt, purpose}` using a server-held secret; put the signed opaque representation into the email link. The database holds the token record, not the raw URL. When `email_jobs` sends a reset email, it can reconstruct the same token from its reference and configured signing key. Expiry and one-time consumption are enforced from the record. HMAC signing keys require key-ID rotation support and must never be exposed to clients.

**Indexes:** `{ userId: 1, requestedAt: -1 }`; TTL `{ expiresAt: 1 }` with `expireAfterSeconds: 0`. Reset and password update should occur atomically or through an equivalent fail-closed process. Return non-enumerating results for password recovery.

## 3.4 `weddings`

**Purpose:** Authoritative tenant settings and all bounded, wedding-level shared state.

| Field | Type | Rules |
|---|---|---|
| `title` | String | Required wedding title. |
| `coupleNames.partner1`, `.partner2` | Strings | Required; used to propose a default slug. |
| `mainWeddingDate` | `YYYY-MM-DD` String | Required; deadline fallback where there are no active events. |
| `timeZone` | IANA String | Required; proposed default `Asia/Kolkata`. |
| `city` | String | Required, distinct from event cities. |
| `slug` | String | Current normalized public website slug. |
| `slugKeys` | String[] | **Current and all former slugs**; deduplicated and immutable once added. Unique across all wedding documents. |
| `theme` | Enum | Proposed `CLASSIC / ROYAL / MODERN`. |
| `websiteStatus` | `DRAFT / PUBLISHED` | Default `DRAFT`. |
| `publishedAt` | Date or null | Explicit publication instant. |
| `youtubeLiveUrl` | String or null | Optional validated YouTube embed. |
| `invitedPeopleCount` | Int | Sum of `1 + companionsAllowed` for ACTIVE `guests`. |
| `guestCapacityLimit` | Int | Default `1000` total people. |
| `rsvpClosedAt` | Date or null | Set once guest access closes; does not silently reopen after rescheduling. |
| `storageUsedBytes` | Safe integer | Bytes committed to READY / pending-delete originals. |
| `storageReservedBytes` | Safe integer | Bytes reserved by outstanding `photos` in `RESERVED` state. |
| `storageQuotaBytes` | Safe integer | Configured 10 GB quota (SDD proposed 10 GiB = 10,737,418,240 bytes; choose unit consistently in UI/config). |
| `galleryLinks.view.version` | Int | Positive version for VIEW sharing link; increment to revoke/rotate. |
| `galleryLinks.view.enabled` | Boolean | Can disable VIEW sharing without deleting photographs. |
| `galleryLinks.upload.version` | Int | Positive version for separate UPLOAD share link. |
| `galleryLinks.upload.enabled` | Boolean | Can disable guest upload separately. |
| `photoRetentionAt` | Date or null | Two calendar years after last active event (main date fallback). |
| `retentionNoticeSentFor` | Date or null | Last retention deadline for which notice was queued. |
| `retentionDeletionStartedAt` | Date or null | Resumable retention cleanup marker. |
| `mailLimits` | Bounded embedded object | Optional per-wedding campaign/send-abuse windows; count only, do not embed campaigns. |

**Indexes:** **unique multikey** `{ slugKeys: 1 }`; `{ websiteStatus: 1, slug: 1 }` only if query plans justify; `{ photoRetentionAt: 1 }` for daily retention sweep.

**Slug rule:** Every `slug` must also be a member of `slugKeys` and be normalized with the same algorithm. MongoDB's unique multikey index prevents two distinct weddings from claiming the same current/old slug; in-document duplicate array entries are blocked by validation. Changing a slug is one atomic update to this wedding document; the old key stays. Published old URLs redirect; unpublished weddings do not expose private content.

**Share links:** One URL per scope is derived from a signed `{weddingId, scope, version, signingKeyId}` payload. Tokens contain no password and are not stored in plaintext; endpoint verifies HMAC **and** current wedding version/enabled status. These wedding-wide links have **no automatic expiry**, unlike short-lived Worker photo-grant URLs.

## 3.5 `wedddings_memberships`

**Purpose:** The single source of truth for organizer role and tenant assignment.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required tenant. |
| `userId` | ObjectId | Required user. |
| `role` | `ADMIN / MANAGER` | All active Admins have equal privileges. |
| `status` | `ACTIVE / REMOVED` | Only ACTIVE memberships authorize requests. |
| `joinedAt` | Date | Membership activation instant. |
| `invitedByUserId` | ObjectId or null | Null for original wedding creator. |
| `removedAt` | Date or null | Only applicable to Managers. |
| `removedByUserId` | ObjectId or null | Admin who removed a Manager. |

**Indexes:** unique `{ weddingId: 1, userId: 1 }`; **partial unique** `{ userId: 1 }` with filter `{ status: 'ACTIVE' }`; `{ weddingId: 1, status: 1, role: 1 }`.

**Role invariant:** Creator gets the first Admin membership at wedding creation. Admins can invite/promote Managers, **but no Admin can demote or remove another Admin**. There must always be at least one Admin. No owner-transfer feature. Manager removal sets membership REMOVED, revokes sessions/authorization, and unassigns their tasks while preserving task content. If a removed user rejoins the *same* wedding after a new valid invite, reactivate the existing membership record rather than insert a duplicate.

## 3.6 `wedding_member_invitations`

**Purpose:** Email-bound invitation to join a wedding as Manager.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required. |
| `emailNormalized` | String | Required recipient address. |
| `displayName` | String or null | Optional. |
| `invitedByUserId` | ObjectId | Required active Admin. |
| `status` | `PENDING / ACCEPTED / REVOKED` | Expiry evaluated from timestamp. |
| `tokenVersion` | Int | Increment on regeneration to invalidate old URLs. |
| `sentAt` | Date or null | Set once Resend accepts sending. |
| `expiresAt` | Date or null | Exactly **7 days after first sentAt**. |
| `acceptedAt` | Date or null | Successful one-use acceptance. |
| `acceptedByUserId` | ObjectId or null | User account linked. |
| `lastSendJobKey` | String or null | Trace to the corresponding email job. |

**Indexes:** `{ weddingId: 1, status: 1, createdAt: -1 }`; partial unique `{ weddingId: 1, emailNormalized: 1 }` with filter `{ status: 'PENDING' }` (if only one pending invitation is permitted); `{ emailNormalized: 1, status: 1 }`.

**Secure flow:** HMAC-signed `{invitationId, version, purpose}` URL proves possession; DB additionally checks recipient email, pending status, sent timestamp and expiry. Acceptance conditionally transitions PENDING→ACCEPTED and joins the user to this wedding in a transaction. Password registration itself still has **no global email verification step**; invite acceptance supplies access to the invited mailbox. A delayed or failed email job cannot cause a prematurely expired invitation.

## 3.7 `events`

**Purpose:** All wedding functions, including Haldi, Mehendi, Sangeet, Wedding and Reception or custom names.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required. |
| `name` | String | Required; free-form customizable. |
| `dateLocal` | `YYYY-MM-DD` String | Required. |
| `startTimeLocal`, `endTimeLocal` | `HH:mm` or null | Optional. |
| `venueName`, `address`, `city`, `country` | Strings or null | Optional event venue details. |
| `location.latitude`, `.longitude` | Number pair or null | Optional; lat -90..90, lon -180..180. |
| `placeId` | String or null | Optional Google Places reference. |
| `description`, `dressCode` | Strings or null | Optional published details. |
| `status` | `ACTIVE / ARCHIVED` | Default ACTIVE. |
| `archivedAt` | Date or null | Archiving is reversible. |
| `sortOrder` | Int | UI ordering. |

**Indexes:** `{ weddingId: 1, status: 1, dateLocal: 1, startTimeLocal: 1, _id: 1 }`; `{ weddingId: 1, updatedAt: -1 }`.

**Rules:** Archiving hides the function from active planning/public website without deleting linked tasks, expenses or photos. Event-date changes can update computed RSVP and retention deadlines using the wedding time zone; once guest RSVP is closed it never automatically reopens. `__v` detects conflicting edits.

## 3.8 `tasks`

**Purpose:** Individual work items, with one organizer assignee at most.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required. |
| `title` | String | Required. |
| `description` | String or null | Optional. |
| `eventId` | ObjectId or null | Must reference event in same wedding. |
| `assigneeUserId` | ObjectId or null | Must have ACTIVE membership in same wedding; null means Unassigned. |
| `dueAt` | Date or null | UTC instant. |
| `status` | `TODO / IN_PROGRESS / COMPLETED` | Default TODO. |
| `priority` | `LOW / MEDIUM / HIGH` | Default MEDIUM. |
| `completedAt` | Date or null | Set/cleared with status. |
| `createdByUserId` | ObjectId | Required creator. |

**Indexes:** `{ weddingId: 1, status: 1, priority: 1, _id: 1 }`; `{ weddingId: 1, assigneeUserId: 1, dueAt: 1 }`; `{ weddingId: 1, eventId: 1 }`.

**Rules:** On Manager removal, affected tasks get `assigneeUserId=null` in a controlled tenant-scoped operation; tasks are not deleted. No task-assignees join collection is used.

## 3.9 `vendors`

**Purpose:** Wedding-specific saved vendor and contact details; Google Places is discovery, not a vendor database.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required. |
| `name`, `category` | String | Required. |
| `phone`, `email`, `address` | String or null | Optional organizer-entered values. |
| `placeId` | String or null | Optional external identifier (respect provider policy). |
| `eventIds` | ObjectId[] | Bounded, deduplicated same-wedding events. |
| `notes` | String or null | Optional. |
| `createdByUserId` | ObjectId | Required organizer. |

**Indexes:** `{ weddingId: 1, name: 1, _id: 1 }`; `{ weddingId: 1, category: 1 }`; optional `{ weddingId: 1, placeId: 1 }`.

**Rules:** Vendors can be linked to expenses and events; no vendor accounts or booking/payment ledger.

## 3.10 `guests`

**Purpose:** Each document represents one primary invitation/household, including allowed companions and one wedding-wide RSVP.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required. |
| `name` | String | Required primary guest name. |
| `emailNormalized` | String | Required; unique among ACTIVE guests within a wedding. |
| `companionsAllowed` | Int | Nonnegative; counts towards cap as `1 + companionsAllowed`. |
| `status` | `ACTIVE / REMOVED` | Default ACTIVE; removed excludes record from capacity and guest access. |
| `invitationStatus` | `NOT_SENT / QUEUED / SENT / FAILED` | UI summary, provider details in email jobs. |
| `invitationTokenVersion` | Int | Increment to revoke old private invitation URL. |
| `rsvpStatus` | `PENDING / ACCEPTED / DECLINED` | Default PENDING. |
| `attendeeCount` | Int | 0 for PENDING/DECLINED; 1..(1+N) for ACCEPTED. |
| `respondedAt` | Date or null | Last attendance change. |
| `respondedBy` | `GUEST / ORGANIZER / null` | Last actor type. |
| `createdByUserId` | ObjectId | Required. |
| `importKey` | String or null | Identifier of confirmed CSV import, stored directly on imported guests. |
| `securityLimits` | Small embedded object | Optional per-invitation RSVP update throttling. |

**Indexes:** partial unique `{ weddingId: 1, emailNormalized: 1 }` where `{status:'ACTIVE'}`; `{ weddingId: 1, status: 1, rsvpStatus: 1, _id: 1 }`; `{ weddingId: 1, status: 1, name: 1, _id: 1 }`; `{ weddingId: 1, importKey: 1 }`.

**Invite token:** Private token = signed `{guestId, weddingId, invitationTokenVersion, purpose}` with server-held HMAC key. Verify status and cutoff against MongoDB on every access. No automatic guest identity login or guest-token MongoDB collection.

**Capacity invariant:** `weddings.invitedPeopleCount = Σ (1 + companionsAllowed)` for all ACTIVE guests, and must be ≤ 1,000. Decreasing a companion allowance below existing confirmed attendance requires organizer attendance correction in the same operation.

**CSV:** Validate → preview → organizer resolves duplicates → confirmation; optionally import only valid rows while reporting rejected rows. Save jobs separately when organizer selects Send. Late-added guests cannot bypass the RSVP cutoff; organizers may still modify attendance.

## 3.11 `expenses`

**Purpose:** Agreed vendor/service costs only; explicitly not payments or budgets.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required. |
| `title`, `category` | String | Required. |
| `agreedCostPaise` | Positive safe integer | INR paise. |
| `eventId` | ObjectId or null | Optional same-wedding event. |
| `vendorId` | ObjectId or null | Optional same-wedding saved vendor. |
| `notes` | String or null | Optional. |
| `createdByUserId` | ObjectId | Required. |

**Indexes:** `{ weddingId: 1, eventId: 1 }`; `{ weddingId: 1, vendorId: 1 }`; `{ weddingId: 1, category: 1, _id: 1 }`.

**Rules:** Use tenant-scoped MongoDB sum aggregation. No paid amount, installments, pending-payment or cash-flow tracking in V1.

## 3.12 `photos`

**Purpose:** One document for an R2 object **from upload reservation to deletion**; replaces separate upload-intent persistence.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId | Required. |
| `eventId` | ObjectId or null | Optional event album. Null represents General/Unassigned. |
| `objectKey` | String | Required unique opaque R2 object key. |
| `status` | `RESERVED / READY / EXPIRED / DELETING / DELETED` | Uploaded guest photo becomes READY after validation, no approval. |
| `declaredSizeBytes` | Int | Required for RESERVED and bounded ≤15 MB. |
| `reservedBytes` | Int | Counts toward wedding `storageReservedBytes` until resolved. |
| `sizeBytes` | Int or null | Verified actual bytes of READY object. |
| `declaredMimeType`, `mimeType` | String | Declared and verified supported MIME (JPEG/PNG/WebP). |
| `originalFilename` | String or null | Sanitized optional display name. |
| `uploadRequestKey` | String | Scope-bound key for idempotent reservation retry. |
| `reservationExpiresAt` | Date or null | Deadline for incomplete upload; checked by cleanup Cron. |
| `uploadScope` | `ORGANIZER / SHARED_UPLOAD` | Authentication path. |
| `uploadedByUserId` | ObjectId or null | Organizer only; guest remains anonymous. |
| `uploadLinkVersion` | Int or null | Current wedding upload-share version at authorization. |
| `verifiedETag` | String or null | R2 version/ETag for delivery/cache. |
| `uploadedAt` | Date or null | Successful READY transition. |
| `deletedAt` | Date or null | Confirmed remote deletion. |
| `deleteError` | Small object or null | Last retryable R2 deletion failure code/time. |

**Indexes:** unique `{ objectKey: 1 }`; unique `{ weddingId: 1, uploadRequestKey: 1 }`; `{ weddingId: 1, status: 1, eventId: 1, createdAt: -1, _id: -1 }`; `{ status: 1, reservationExpiresAt: 1 }`; `{ weddingId: 1, status: 1, createdAt: -1, _id: -1 }`.

**Upload flow:** (1) Authorize organizer/session or wedding-wide UPLOAD link; (2) transactionally guard and increase wedding reserved bytes and insert `RESERVED` photo; (3) issue short presigned R2 URL using this record's `objectKey`; (4) after client upload, server checks R2 HEAD + content signature/size and conditionally transitions photo READY while moving its reserved bytes into used bytes in a MongoDB transaction. If actual object exceeds reserved/allowed size, reject, remove object and release reservation; no quota bypass. An abandoned `RESERVED` record is expired/cleaned by scheduled maintenance—not TTL-deleted before R2 object cleanup. Repeated finalize/delete requests must be idempotent.

**Gallery:** `/gallery` reads `READY` photos by `weddingId` with optional `eventId`. Event albums and All Photos are **query views**; no album documents. Worker grants are short-lived, signed and verified before CDN cache; no public R2 bypass. The raw R2 binary is never stored in MongoDB. Retention deletes objects two years after the final active event, with advance notice.

## 3.13 `email_jobs`

**Purpose:** Durable per-recipient outbox for organizer invitations, guest invitations/reminders, password resets and retention notices; includes campaign/batch metadata and limited webhook state.

| Field | Type | Rules |
|---|---|---|
| `weddingId` | ObjectId or null | Required for wedding operations; null permitted only for account password-reset jobs. |
| `jobKey` | String | **Globally unique** logical send key, stable under retries. |
| `type` | `MANAGER_INVITE / GUEST_INVITE / GUEST_REMINDER / PASSWORD_RESET / RETENTION_NOTICE` | Explicit type enum. |
| `recipientEmailNormalized` | String | Immutable snapshot. |
| `recipientName` | String or null | Optional snapshot. |
| `recipientRef` | Embedded `{kind, id, version}` | Links to guest/member invite/password token/notice owner as applicable. |
| `campaignKey` | String or null | Shared key across manually initiated recipient jobs; **not** a separate document. |
| `campaignMeta` | Small embedded object | Initiating organizer, label, requestedAt and options as needed. |
| `payloadSnapshot` | Embedded bounded object | Immutable safe template inputs; avoid plaintext passwords/tokens. |
| `status` | Enum | `PENDING / PREPARED / LEASED / SUBMITTED / DELIVERED / RETRY_WAIT / UNCERTAIN / FAILED / BOUNCED / COMPLAINED / CANCELLED`. |
| `attempts` | Int | Number of provider attempts. |
| `nextAttemptAt` | Date | Scheduler due time. |
| `batch.key` | String or null | Stable provider idempotency key shared across fixed batch. |
| `batch.ordinal`, `.size` | Int or null | Fixed send order and membership size after preparation. |
| `batch.payloadDigest` | String or null | Digest of immutable full batch payload; detects changes. |
| `lease.owner`, `.until` | String/Date or null | Worker lease; protects overlapping Cron calls. |
| `providerMessageId` | String or null | Resend provider ID when accepted. |
| `providerSubmittedAt`, `deliveredAt`, `failedAt` | Dates or null | Separate API acceptance from actual delivery. |
| `recentProviderEventIds` | Bounded String[] | Small LRU-type list for webhook replay defense. |
| `lastProviderEventAt` | Date or null | Monotonic event handling and debugging. |
| `lastError` | Small `{code, at}` or null | Non-sensitive failure summary. |

**Indexes:** unique `{ jobKey: 1 }`; `{ status: 1, nextAttemptAt: 1, 'lease.until': 1 }`; `{ 'batch.key': 1, 'batch.ordinal': 1 }` (nonunique); partial unique `{ providerMessageId: 1 }` where providerMessageId is String; `{ weddingId: 1, campaignKey: 1, createdAt: -1 }`; `{ weddingId: 1, type: 1, createdAt: -1 }`.

**Email job behavior:** API creates one job per intended recipient, with a job key that prevents accidental repeat sends. Only the organizer explicitly initiates RSVP reminder jobs. Vercel Cron atomically selects due jobs, fixes an immutable group of ~20 as a batch inside an eligible transaction, and writes **the same `batch.key`, payload digest and membership across all grouped job documents**. The provider call is outside MongoDB transaction; resend on a transient error uses the identical batch payload/key. Provider idempotency has a finite window: if the send result is unknown after that window, mark jobs `UNCERTAIN` and reconcile rather than blindly retrying.

Resend webhook signature is verified before changing state. Provider events mutate the corresponding job; states must transition monotonically so replayed/out-of-order events cannot downgrade or duplicate the delivery result. A bounded event ID list is not a full event archive. For large campaigns, paginate by `campaignKey` and aggregate job statuses—do not embed all recipient jobs in the wedding document. Cron runs multiple ~20-email batches per invocation subject to deployment/provider limits.

# 4. Index Inventory and Query Patterns

| Collection | Required indexes (beyond default `_id`) | Main query |
|---|---|---|
| `users` | unique `{emailNormalized:1}` | Login and account lookup. |
| `sessions` | unique `{tokenHash:1}`; `{userId:1,revokedAt:1}`; TTL `expiresAt` | Cookie lookup and revocation. |
| `password_reset_tokens` | `{userId:1,requestedAt:-1}`; TTL `expiresAt` | Token replay/expiry. |
| `weddings` | unique multikey `{slugKeys:1}`; `{photoRetentionAt:1}` | Public slug/redirect, retention sweep. |
| `wedddings_memberships` | unique `{weddingId:1,userId:1}`; partial unique `{userId:1}` ACTIVE; `{weddingId:1,status:1,role:1}` | Authorization, role management. |
| `wedding_member_invitations` | `{weddingId:1,status:1,createdAt:-1}`; partial unique pending `{weddingId:1,emailNormalized:1}` | Invite lookup and dedupe. |
| `events` | `{weddingId:1,status:1,dateLocal:1,startTimeLocal:1,_id:1}` | Active event list and cutoff. |
| `tasks` | `{weddingId:1,status:1,priority:1,_id:1}`; `{weddingId:1,assigneeUserId:1,dueAt:1}` | Dashboard and assigned tasks. |
| `vendors` | `{weddingId:1,name:1,_id:1}`; `{weddingId:1,category:1}` | Saved vendor list and filters. |
| `guests` | partial unique active `{weddingId:1,emailNormalized:1}`; paginated status/name indexes | Guest search and RSVPs. |
| `expenses` | `{weddingId:1,eventId:1}`; `{weddingId:1,vendorId:1}` | Expense totals and filters. |
| `photos` | unique `objectKey`, unique `{weddingId,uploadRequestKey}`; gallery and reservation-sweep indexes | Upload idempotency, private gallery, cleanup. |
| `email_jobs` | unique `jobKey`; due queue; `batch.key`; `{weddingId,campaignKey}` | Cron dispatch, retry, campaign progress. |

**Query discipline:** Every organizer-facing resource query and aggregation must filter by trusted `weddingId`. Cross-document references must be rechecked. Compound indexes should follow the actual filter/sort; do not create unused indexes simply because a UI filter is possible. Paginated sorting uses `_id` as a stable tie-breaker. Search on up to 1,000 guest records can begin with indexed normalized prefixes and server pagination; add more advanced search only if justified.

**MongoDB behavior to verify in tests:** A unique multikey index blocks duplicate slug keys **across different wedding documents**, not duplicate values **inside the same document**. Validate/normalize `slugKeys` as a unique set. Partial indexes apply only to documents matching their filter; token expiry is time-checked even when TTL cleanup lags.

# 5. Atomicity, Concurrency and Key Workflows

## 5.1 Registration, wedding creation and the first Admin

1. Register `users` with original `email`, server-derived `emailNormalized`, and an Argon2id password hash; do not require email verification.
2. For an unattached account, transactionally create `weddings` (draft, zero counters and slugKeys containing current slug) and insert an ACTIVE ADMIN row in `wedddings_memberships`.
3. A unique index on active user membership stops two simultaneous wedding creations for the same user. A unique multikey index on `weddings.slugKeys` prevents new/current/old URL collisions.
4. On retry, return the existing membership/wedding if the request is logically identical, or return a specific conflict. Do not create duplicate wedding documents after an unknown transaction commit.

## 5.2 Organizer invitations, role changes and member removal

- An Admin inserts a `wedding_member_invitations` row and enqueues a `MANAGER_INVITE` in `email_jobs`.
- After Resend accepts sending, record `sentAt` and `expiresAt = sentAt + 7 days`; verify these fields on every acceptance.
- A valid signed invitation accepted by the intended mailbox links/creates user, conditionally inserts or reactivates a membership and marks invitation ACCEPTED in a transaction. Reject if the user already has an ACTIVE membership for another wedding.
- Promotion: update active MANAGER → ADMIN after checking actor is active ADMIN. **No Admin → MANAGER, ADMIN → REMOVED, or Admin account-removal endpoint.**
- Removing Manager: mark membership REMOVED, prevent authorization immediately and revoke sessions. Unassign tasks referencing that user in a transaction or resumable, tenant-scoped cleanup process. Never hard-delete tasks.

## 5.3 RSVP cutoff and guest capacity

**Invariant:** `weddings.invitedPeopleCount = Σ(1+companionsAllowed)` for ACTIVE guests, and `0 <= invitedPeopleCount <= guestCapacityLimit=1000`.

- Manual add/import transaction guards capacity on `weddings` and inserts selected guests in the *same* MongoDB transaction. If two admins import concurrently, one retries/revalidates. On conflict, return precise imported/skipped row results rather than silently exceeding capacity.
- CSV: parse and preview first; duplicates within the file or with active DB records must be resolved; invalid rows may be explicitly skipped after preview and confirmation. Revalidate duplicates and quota at commit. `importKey` plus deterministic per-row identity supports safe client retries without an extra idempotency collection.
- RSVP invariant: PENDING/DECLINED implies attendeeCount=0; ACCEPTED implies `1 <= attendeeCount <= 1+companionsAllowed`. Guest token only permits mutation before cutoff. Organizer overrides are allowed afterward.
- **Cutoff:** proposed instant is midnight **wedding-local time** seven calendar days before earliest active event; fallback main wedding date. On first observed expiry, record `weddings.rsvpClosedAt`, and never silently reopen after rescheduling. Token/authorization checks calculate current cutoff and check closure marker; MongoDB TTL is never used to enforce RSVPs.

## 5.4 Wedding URL alias and gallery links

- Store normalized current and historical slugs together in `weddings.slugKeys`. A single atomic wedding-document update changes `slug` and `$addToSet` the new slug. The unique index rejects conflict with all other weddings' current/old slugs. If old alias requested while PUBLISHED, redirect to current; do not serve DRAFT site publicly.
- For VIEW and UPLOAD, generate different purpose-bound signed share URLs using `weddings.galleryLinks[scope].version`. Rotate version to revoke; link does not expire automatically. Private Worker image grants are **separate and short-lived**.

## 5.5 Photo reservation and deletion using only `photos` and `weddings`

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Next.js API
  participant W as weddings
  participant P as photos
  participant R as R2
  B->>A: Request upload authorization
  A->>W: Transaction: check quota and reserve bytes
  A->>P: Insert RESERVED photo in same transaction
  A-->>B: Short-lived presigned R2 PUT
  B->>R: Direct original-file upload
  B->>A: Complete reserved photo
  A->>R: HEAD and MIME/signature validation
  A->>P: Transaction: RESERVED -> READY
  A->>W: Same transaction: reserved -> used bytes
  A-->>B: Photo ready in private gallery
```

**Invariant:** `storageUsedBytes + storageReservedBytes <= storageQuotaBytes`, initially 10 GB under the configured interpretation, with verified per-file limit <=15 MB. If the R2 original is missing, oversize or invalid, do not transition READY. On failed/expired upload, remove any orphan R2 object then mark `EXPIRED` and release reserved bytes exactly once. R2 file deletion: READY → DELETING → remote delete → DELETED, then decrement used bytes once. Use a scheduled cleanup that resumes safely after crashes. No automatic thumbnail/compression or guest approval.

## 5.6 Email delivery without extra job/campaign/batch collections

```mermaid
sequenceDiagram
  participant O as Organizer
  participant A as Next.js API
  participant J as email_jobs
  participant C as Vercel Cron
  participant R as Resend
  O->>A: Send selected invitations / manual reminders
  A->>J: Insert durable recipient jobs (campaignKey)
  C->>A: Protected cron dispatch request
  A->>J: Transaction: prepare fixed batch (~20) and lease
  A->>R: Resend batch with stable batch.key
  R-->>A: Provider acceptance or error
  A->>J: Update each recipient status / nextAttemptAt
  R->>A: Signed delivery/bounce webhook
  A->>J: Monotonic per-job status update
```

**Batch formation:** Select due jobs; within a short MongoDB transaction assign one immutable `batch.key`, deterministic ordinal/size and payload digest to the chosen group, set lease, and commit **before** calling Resend. Recovered Cron runs find already-prepared groups and retry as a fixed set, preserving provider idempotency. No single job can be leased into two batches concurrently. Only a subset of a batch may have a confirmed provider ID, so reconcile individual job statuses carefully rather than resending confirmed recipients.

**Failure limits:** Provider calls are outside transactions; network uncertainty can leave send outcome unknown. Retry safely only within the provider idempotency window with exact same payload/key; otherwise mark UNCERTAIN for reconciliation. A webhook is signature-validated, linked by providerMessageId and deduped by bounded recent events and monotonic state transitions. This stores **current delivery state**, not unlimited delivery event history. Cron can process multiple fixed batches per run, subject to a suitable Vercel commercial plan, execution time and Resend limits. RSVP reminders are only queued on organizer action.

## 5.7 Lightweight rate limiting without another MongoDB collection

- Vercel WAF provides coarse anonymous-IP and route abuse protection; Cloudflare Worker provides private media request limits.
- For per-account password reset/login and per-guest RSVP updates, maintain *bounded*, atomic counters on `users` or `guests`, each tagged with its window start. No unbounded IP lists are embedded in weddings.
- For per-wedding email/vendor usage, use bounded daily counters under `weddings` and enforce provider quotas and explicit sending limits.
- **Limitation:** This deliberately avoids a general-purpose distributed anonymous-IP rate-limit counter. Validate WAF/Worker coverage on the final hosting plan before opening public endpoints.

# 6. Mongoose / TypeScript Implementation Conventions

## 6.1 Explicit collection mapping (mandatory)

```ts
// One model -> one exact approved collection name.
export const COLLECTIONS = {
  USER: 'users',
  SESSION: 'sessions',
  PASSWORD_RESET_TOKEN: 'password_reset_tokens',
  WEDDING: 'weddings',
  MEMBERSHIP: 'wedddings_memberships',
  MEMBER_INVITATION: 'wedding_member_invitations',
  EVENT: 'events',
  TASK: 'tasks',
  VENDOR: 'vendors',
  GUEST: 'guests',
  EXPENSE: 'expenses',
  PHOTO: 'photos',
  EMAIL_JOB: 'email_jobs',
} as const;

// Use the third parameter to prevent automatic Mongoose collection naming.
export const Membership =
  mongoose.models.WeddingMembership ??
  mongoose.model('WeddingMembership', membershipSchema, COLLECTIONS.MEMBERSHIP);
```

**Repository boundary:** Each organizer request resolves authenticated user → ACTIVE membership → trusted wedding ID. Repository methods accept an `OrganizerContext`, not user-submitted wedding IDs. Validate foreign keys (event/vendor/assignee) against same wedding, including array IDs and aggregation pipelines. For public links, validate HMAC scope/version and derive wedding from the signed token before any query.

## 6.2 Critical index definitions

```ts
// Slug uniqueness across current URLs and former aliases.
weddingSchema.index({ slugKeys: 1 }, { unique: true });

// Only one ACTIVE membership per user, with history retained.
membershipSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } },
);
membershipSchema.index({ weddingId: 1, userId: 1 }, { unique: true });

// Duplicate email is only prohibited for ACTIVE guest records.
guestSchema.index(
  { weddingId: 1, emailNormalized: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } },
);

// One pending photo reservation request can be retried safely.
photoSchema.index({ weddingId: 1, uploadRequestKey: 1 }, { unique: true });

// One logical recipient email send per operation.
emailJobSchema.index({ jobKey: 1 }, { unique: true });
```

## 6.3 Atomic quota reservation sketch

```ts
// Conceptual pseudocode, not production-ready without error handling.
await mongoose.connection.transaction(async (session) => {
  const wedding = await Wedding.findOneAndUpdate(
    {
      _id: weddingId,
      $expr: {
        $lte: [
          { $add: ['$storageUsedBytes', '$storageReservedBytes', declaredBytes] },
          '$storageQuotaBytes',
        ],
      },
    },
    { $inc: { storageReservedBytes: declaredBytes } },
    { session, new: true },
  );
  if (!wedding) throw new Error('PHOTO_QUOTA_EXCEEDED');
  await Photo.create([{
    weddingId, status: 'RESERVED', declaredSizeBytes: declaredBytes,
    reservedBytes: declaredBytes, objectKey, uploadRequestKey,
    reservationExpiresAt, uploadScope,
  }], { session });
});
```

**Practical warning:** In a multi-document transaction, every Mongoose operation must receive the same transaction session. Do not call Resend or R2 inside MongoDB transactions. Version updates on `findOneAndUpdate` must explicitly include an expected `__v` predicate/increment; `save()` optimistic concurrency does not automatically cover arbitrary update methods.

# 7. Security, Expiration, Privacy and Operational Maintenance

| Concern | Implementation rule |
|---|---|
| Password security | Argon2id, no raw passwords; secrets stored in deployment environment. |
| Session invalidation | Check revoked/expiry/version; TTL is only cleanup. |
| Password reset | Signed one-time records; 30-minute proposed expiry, anti-enumeration and throttling. |
| Admin rules | All Admins equal; Admin removal/demotion forbidden even via direct/bulk endpoints. |
| Cross-tenant references | Every mutation filters wedding and verifies related IDs belong to same wedding. |
| CSV guest data | Preview and confirm; duplicate email protection; partial valid-only import with accurate row report. |
| Guest RSVP | Link expires 7 calendar days before first event; late organizer manual overrides allowed. |
| Shared gallery links | No automatic expiry; independent VIEW / UPLOAD scopes and revocation versions. |
| Photo originals | Private R2; Worker verifies short-lived media grant *before* cache access. |
| Photo retention | Two years after last active event, with advance notices and resumable deletion. |
| Email | Cron protected by `CRON_SECRET`; fixed batches, idempotency and webhook signature checks. |
| Logging | No raw links, cookies, reset URLs, private credentials or guest email exports in logs. |

**Scheduled maintenance:** Protected Vercel Cron endpoints can perform several bounded operations against the approved collections: (a) process due `email_jobs`; (b) release expired `photos` reservations, reconcile R2 and retry DELETING; (c) schedule retention notices via `email_jobs`; (d) enforce retention deletion against `photos`/R2; (e) optionally mark past RSVP closure in `weddings`. There is no separate maintenance-job collection; operations must be idempotent and rescan-recoverable.

**Retention edge case:** Photo metadata cannot be TTL-deleted before physical R2 cleanup, or the application loses the object key needed to finish deleting it. Keep tombstone/status fields until remote object removal and quota reconciliation finish.

# 8. Validation and Database Acceptance Tests

| ID | Required scenario / expected outcome |
|---|---|
| DB-01 | Only the 13 exact collection names are created by app initialization/migrations. |
| DB-02 | Concurrent registrations with same normalized email: at most one user. |
| DB-03 | Concurrent wedding creation by same user: at most one ACTIVE membership/wedding. |
| DB-04 | Current vs historical slug collision across weddings is rejected. |
| DB-05 | Duplicate `slugKeys` within one wedding are prevented by schema/service validation. |
| DB-06 | All Admins may promote Managers; no Admin can demote/remove any Admin. |
| DB-07 | Removing Manager denies access and unassigns tasks without deleting them. |
| DB-08 | Manager invite cannot be accepted after sentAt + 7 days; delayed sends start expiry only on send. |
| DB-09 | Guest link cannot access RSVP on/after wedding-local cutoff. |
| DB-10 | Two concurrent imports/adds never push total people above 1,000 including +N. |
| DB-11 | Duplicate guest emails inside CSV/existing active guests are resolved before commit. |
| DB-12 | Confirmed partial CSV import saves valid rows and reports invalid/skipped rows. |
| DB-13 | Accepted RSVP cannot exceed 1+N; organizer can override after cutoff. |
| DB-14 | Guest invitation revoked/version-rotated becomes unusable. |
| DB-15 | VIEW and UPLOAD shared links are distinct, nonexpiring and independently revocable. |
| DB-16 | Cross-tenant event/vendor/assignee references are rejected. |
| DB-17 | Tasks default MEDIUM and have at most one assignee. |
| DB-18 | Expense agreed cost stored as safe integer paise, not payment ledger. |
| DB-19 | Two concurrent photo reservations never exceed the configured 10 GB quota. |
| DB-20 | Abandoned upload reservation releases quota exactly once after safe R2 cleanup. |
| DB-21 | Photo finalization verifies actual R2 object size/MIME before READY. |
| DB-22 | Deleted photo cannot be fetched via a stale shared gallery link; Worker grants are short-lived. |
| DB-23 | Repeated Cron invocations cannot lease one email job into two different fixed batches. |
| DB-24 | Provider timeout/retry preserves the same batch membership, payload and idempotency key. |
| DB-25 | Replayed and out-of-order webhooks do not corrupt per-recipient delivery status. |
| DB-26 | Password reset token is one-use; sessions revoked after password change. |
| DB-27 | Event rescheduling/archive changes deadlines without silently reopening closed RSVPs. |
| DB-28 | Two-year R2 photo retention deletion is resumable and notices are not duplicated. |
| DB-29 | Seed two weddings: no tenant crossing through direct reads, writes, CSV, email, uploads or aggregations. |
| DB-30 | Query plans for guest pagination and email-due dispatch use declared indexes at realistic V1 sizes. |

# 9. Migration, Deployment and Change Governance

**New database:** Provision only the 13 named collections and their indexes in a controlled migration before live traffic. Disable unreviewed automatic index creation in production and audit application model registrations. Ensure Mongoose's explicit collection naming always matches Section 1. Create seeded test weddings in a separate database/environment, not production.

**If migrating from v1.0 prototype data:** This document does **not** imply migration has already occurred. Create a scripted, verified migration that moves wedding roles to `wedddings_memberships`, puts guest RSVP on `guests`, merges in-progress photo reservations into `photos`, moves slug aliases into `weddings.slugKeys`, and consolidates email campaign/batch state into `email_jobs`. Only drop old application-managed collections after backup, verification and a planned rollback window. Do not run this migration blindly against live data.

**Schema evolution:** Additive fields with backfill and backward-compatible read logic; indexed uniqueness requires deduplication before build; large data rewrites in bounded operations. Version APIs/Zod schemas alongside Mongoose models. Maintain a documented index checklist in the repository. Database backups and restore drills are essential even at 10–50 weddings.

**Change control:** The user's exact 13-collection list is the governing scope. Feature changes that cannot be supported safely by embedding/fields must be discussed before creating another collection. The SDD's data-model section must be aligned to this v1.1 catalog at the next SDD revision.

# 10. Official Technical References

- MongoDB unique/multikey indexes: https://www.mongodb.com/docs/manual/core/indexes/index-types/index-multikey/
- MongoDB unique indexes: https://www.mongodb.com/docs/manual/core/index-unique/
- MongoDB multi-document transactions: https://www.mongodb.com/docs/manual/core/transactions/
- MongoDB TTL indexes: https://www.mongodb.com/docs/manual/core/index-ttl/
- Mongoose schemas and indexes: https://mongoosejs.com/docs/guide.html
- Resend email batch idempotency: https://resend.com/changelog/batch-idempotency-keys
- Vercel Cron Jobs: https://vercel.com/docs/schedules/cron-jobs

---

**Document status:** Database design v1.1 uses **exactly 13 application-managed collections**. Lower-level schema naming, indexes and maintenance algorithms are engineering proposals; user-defined product rules and the exact collection inventory remain authoritative.
