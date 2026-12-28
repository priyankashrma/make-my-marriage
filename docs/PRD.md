# Make My Marriage
## Product Requirements Document — Version 1 (V1)

**Document status:** Draft for detailed review (revision 1.2 — errors and edge cases)  
**Prepared:** 12 November 2026  
**Product:** Make My Marriage  
**Release:** Public web application, V1  
**Scope basis:** User-approved V1 product summary and feature inventory  
**Important:** Open decisions in Section 14 remain unapproved; this document does not silently settle them.

---

## 1. Executive Summary

Make My Marriage is a responsive web application for planning and coordinating Indian weddings. It provides a **single wedding-centric workspace** shared by the bride, groom, and invited family organizers. Organizers can manage wedding events, tasks, expenses, nearby vendors, guest invitations, RSVPs, a themed wedding website, a private photo gallery, and a YouTube livestream. Guests access relevant experiences through links or QR codes **without accounts**.

The product is designed for families, not professional planners managing many clients. **One authenticated user account belongs to one wedding; one wedding can have multiple organizers.** Wedding data must remain isolated from all other wedding workspaces on the platform.

## 2. Problem, Audience, and Value Proposition

### Problem

Wedding planning information is spread across conversations, spreadsheets, notes, and vendor contacts. Multiple family members need to coordinate tasks and spending, while guests need convenient access to invitations, event details, photos, and livestreams.

### Primary users

- **Admin:** The wedding organizer who creates the workspace and can manage the manager team.
- **Manager:** A bride, groom, or family member invited to collaborate with full operational access.
- **Guest (unauthenticated):** An invitee who opens an invitation URL, responds to an RSVP, and uses authorized guest links for photos and livestream access.

### Value proposition

One wedding, one shared source of truth, simple organizer tools, and frictionless guest experiences.

## 3. Goals and Non-Goals

### V1 goals

1. Make it possible to create one wedding workspace and invite multiple family organizers.
2. Let organizers track events, responsibilities, and total recorded expenses centrally.
3. Make local vendor discovery and saving vendor contacts straightforward.
4. Let organizers invite households through personalized email links and track responses.
5. Publish a themed wedding website with ceremony details and embedded YouTube livestream.
6. Enable private, link-based photo viewing and uploads by both organizers and guests.
7. Deliver a secure, mobile-friendly, publicly usable product without requiring live collaboration.

### V1 non-goals

No multi-wedding accounts, planner agency dashboard, granular permissions, budget forecasting, installment/payment ledger, accommodation or travel management, online bookings, payment processing, guest logins, automated WhatsApp messaging, real-time collaboration, in-app notifications, advanced AI, or native mobile apps. A detailed exclusion list appears in Section 13.

## 4. Product Rules and Permission Model

| Rule | Requirement |
|---|---|
| Wedding ownership | All operational data belongs to one wedding workspace. |
| Account membership | An authenticated user account belongs to exactly one wedding. |
| Organizers | A wedding may contain multiple Admin/Manager accounts; whether multiple Admins are allowed is pending. |
| Manager access | Full create/read/update/delete access to planning modules and shared expenses. |
| Admin access | All Manager abilities, plus invitation/removal and management of Manager accounts. |
| Guests | No authenticated account or role. Guest capabilities are controlled by possession of authorized links. |
| Cross-wedding access | Never permitted, including by changing URLs or resource identifiers. |
| Collaboration | Changes can become visible on page reload/revisit; live synchronization is not required. |

**Security clarification:** Although guests do not sign in, unique RSVP/gallery links must still be appropriately protected, difficult to guess, revocable where needed, and subject to abuse controls. User-facing activity feeds are not required; essential security/event logs are allowed.

## 5. End-to-End User Journeys

### Journey A — Create and manage a wedding

1. A new user registers or signs in using email.
2. They create the wedding with couple names, primary date, and location.
3. The system creates the workspace and grants the creator Admin access.
4. The Admin invites family members by email; invitees join as Managers.
5. Organizers manage the same wedding events, tasks, expenses, vendors, and guest list.

### Journey B — Plan a ceremony

1. An organizer creates a Haldi, Sangeet, Wedding, or custom event.
2. They add date, time, venue, and optional description/dress code.
3. They create event-linked tasks, assign organizers, and enter event-linked expenses.
4. They associate selected vendors with that event.
5. Event details appear on the wedding website when published.

### Journey C — Invite a guest household

1. Organizer creates one invitation record for a primary guest and specifies +N companions.
2. System creates an unguessable unique invitation URL.
3. Organizer sends an email invitation (or manually shares via WhatsApp).
4. Guest opens the link without signing in and submits a response/attendee count.
5. Organizers view the updated RSVP totals and can send email reminders.

### Journey D — Share wedding memories

1. Organizer sets up photo albums and enables an authorized gallery link/QR code.
2. Organizers and guests upload photos via their available access paths.
3. Authorized guests browse the private gallery; moderation behavior is pending.
4. Organizer adds a YouTube livestream URL for display on the wedding website.

## 6. Functional Requirements

**Priority notation:** All requirements in this section are **V1 in scope** unless explicitly marked *Pending decision*. IDs are stable references for design, engineering, and QA.

### FR-01 — Authentication and Wedding Setup

- **FR-01.1:** Support organizer registration, email/password sign-in, sign-out, and password reset.
- **FR-01.2:** Allow a new registered user to create one wedding with couple names, title, main date, city/location, and optional cover image.
- **FR-01.3:** Automatically associate the creator with the new wedding as Admin.
- **FR-01.4:** Prevent an existing wedding member from creating or joining a second wedding.
- **FR-01.5:** Allow invited organizers to accept email invitations and join the inviter's wedding through a secure flow.
- **FR-01.6:** Enforce wedding ownership and role checks on server-side operations.

**Acceptance criteria:** A first-time user can create a wedding and open its dashboard; a Manager can join through a valid invite; another wedding's identifiers cannot be used to access its records; duplicate/expired organizer invitations are handled safely.

### FR-02 — Wedding Dashboard

- **FR-02.1:** Show couple/wedding name, main date, and days until wedding.
- **FR-02.2:** Show upcoming wedding functions in chronological order.
- **FR-02.3:** Show task totals by status, overdue tasks, the current organizer's assigned tasks, and the count of open High-priority tasks.
- **FR-02.4:** Show total recorded expenses and event-level summaries, **not** budget-versus-actual data.
- **FR-02.5:** Show invitation/RSVP totals including confirmed, declined, and pending.
- **FR-02.6:** Provide navigation shortcuts to the core modules.

**Acceptance criteria:** Dashboard totals match underlying records after refresh; newly created wedding displays useful empty states rather than misleading zeros or errors.

### FR-03 — Wedding Event Management

- **FR-03.1:** Create, view, edit, and delete custom wedding events.
- **FR-03.2:** Store event title, description, date, start time, venue/location, and optional dress code/theme.
- **FR-03.3:** Order events chronologically and support all common Indian wedding functions without restricting names to a preset list.
- **FR-03.4:** Allow tasks, expenses, and vendors to be associated with an event.
- **FR-03.5:** Use published event details in the wedding website.

**Acceptance criteria:** Events can be created and reordered by their scheduled date/time; changing event information updates related views upon reload. **Pending decision:** deletion behavior for an event with linked data (block deletion, unlink records, or archive).

### FR-04 — Collaborative Task Management

- **FR-04.1:** Create, view, edit, and delete tasks with title, notes, optional event, due date, assignee, and priority.
- **FR-04.2:** Support statuses **To Do**, **In Progress**, and **Completed**.
- **FR-04.3:** Assign tasks to existing organizers of the same wedding.
- **FR-04.4:** Show All Tasks and My Tasks views.
- **FR-04.5:** Filter tasks by event, status, assignee, and priority; mark overdue work based on due date and completion state.
- **FR-04.6:** Show task counts, due-soon summaries, and the number of open High-priority tasks on the dashboard.
- **FR-04.7:** Each task must have exactly one priority: **Low**, **Medium**, or **High**. Organizers can set or change priority during task creation or editing. Priority is independent of task status and due date.
- **FR-04.8:** Display task priority clearly in All Tasks and My Tasks; support sorting tasks by priority (**High → Medium → Low**). A **Medium** default for new tasks is proposed, pending confirmation in D-13.

**Acceptance criteria:** An Admin or Manager can create a task with Low, Medium, or High priority; edit that priority; filter and sort tasks by priority in All Tasks and My Tasks; and see changes after refresh. Open High-priority tasks are correctly counted on the dashboard (statuses To Do and In Progress). Changing priority does not change status or due date. A removed organizer is no longer selectable for new assignments. No real-time transport or in-app notifications are needed.

### FR-05 — Organizer Management

- **FR-05.1:** Admin can invite Managers through email.
- **FR-05.2:** Display organizer name, email, and role in a shared organizer list.
- **FR-05.3:** Admin can remove Manager access from the wedding.
- **FR-05.4:** Managers cannot invite, remove, or administer other organizers.
- **FR-05.5:** All active organizers can access and manage the same wedding modules, including all expenses.

**Acceptance criteria:** Admin invite creates a join path; Manager sees the wedding upon acceptance; removed Manager can no longer access protected wedding data. **Pending decision:** single versus multiple Admin accounts and Admin handover.

### FR-06 — Expense Tracker

- **FR-06.1:** Create, view, edit, and delete expense records.
- **FR-06.2:** Capture title, amount, category, optional notes, and optional event/vendor associations.
- **FR-06.3:** Present a searchable and filterable expense list.
- **FR-06.4:** Show total recorded expenses and summaries by category, event, and vendor.
- **FR-06.5:** Make all expense data visible and editable to both Admin and Managers.
- **FR-06.6:** Prevent invalid/non-positive amounts and avoid duplicate totals in aggregation.

**Acceptance criteria:** Recorded expense totals recalculate accurately after create/edit/delete; no budget, installment, part-payment history, payer ledger, or payment gateway appears. **Pending decision:** whether the amount is the total agreed cost or actual spent amount. V1 should not imply both without explicit agreement.

### FR-07 — Vendor Management and Nearby Discovery

- **FR-07.1:** Search vendors by service category and location/city using an external places provider (Google Places is the proposed integration).
- **FR-07.2:** Show information available from the provider: business name, address/location, rating, phone, website, and map directions where offered.
- **FR-07.3:** Let organizers save a discovered vendor or manually create one.
- **FR-07.4:** Create, view, edit, and remove wedding vendor entries with name, category, contact fields, and event associations.
- **FR-07.5:** Link expenses to selected vendors and display the total recorded cost per vendor.
- **FR-07.6:** Provide a graceful fallback if external discovery is unavailable or a category returns no results.

**Acceptance criteria:** Vendor search returns provider-sourced listings for a chosen location where available; organizers can manually add a vendor without search; expenses linked to a vendor appear in vendor totals. Provider display/caching restrictions and usage charges are implementation constraints.

### FR-08 — Guest and RSVP Management

- **FR-08.1:** Create, view, edit, and remove guest invitation records containing the primary guest name, email, and allowed companion count (+N).
- **FR-08.2:** Issue one unique invitation URL per primary guest/family record, rather than profiles for each accompanying person.
- **FR-08.3:** Allow RSVP submission without guest login, including response status and final number of attendees within the allowed party size.
- **FR-08.4:** Show invitation-level status and aggregate invited capacity, accepted attendees, declines, and pending responses.
- **FR-08.5:** Support searching and managing invitations from the organizer view.
- **FR-08.6:** Prevent over-capacity RSVPs and ensure one household's link cannot expose another household's private details.

**Acceptance criteria:** An invitation with +2 permits at most three attendees including the primary invitee; guest can respond through their unique URL; organizers see appropriate aggregate counts after refresh. **Pending decision:** whole-wedding versus event-specific RSVP.

### FR-09 — Email Invitations and Reminders

- **FR-09.1:** Generate unguessable personalized invitation links for guest records.
- **FR-09.2:** Send invitation emails containing wedding identification, essential details, and the unique RSVP link.
- **FR-09.3:** Allow organizers to resend invitation emails and send RSVP reminder emails.
- **FR-09.4:** Provide an organizer-only button to manually share an invitation link through WhatsApp.
- **FR-09.5:** Record basic invitation state (e.g., not sent/sent/send failed) without claiming email delivery or read confirmation unless a provider supplies that data.
- **FR-09.6:** Prevent repeated submissions from unexpectedly multiplying guest records; allow appropriate RSVP updates from the same link.

**Acceptance criteria:** A valid invitation email sends with the correct unique URL; a guest submits an RSVP without login; send failures are communicated to the organizer; WhatsApp sharing is manually initiated, not automatically sent. **Pending decision:** manual reminders only or scheduled reminders as well.

### FR-10 — Wedding Website and Themes

- **FR-10.1:** Generate one wedding website for each wedding workspace.
- **FR-10.2:** Offer two or three predefined responsive themes (e.g., Classic, Royal, Modern).
- **FR-10.3:** Show couple names, main date, optional cover photo, wedding functions, event timings, venues, and map/directions links.
- **FR-10.4:** Provide relevant links/entry points to invitation RSVP, authorized photo gallery, and embedded livestream.
- **FR-10.5:** Let organizers choose a theme and publish/update their wedding information; no drag-and-drop editor.
- **FR-10.6:** Keep personalized RSVP URLs and private gallery access distinct from any publicly accessible wedding content.

**Acceptance criteria:** An organizer can select a theme and view an attractive mobile-friendly wedding site; event edits are reflected when published/refreshed; guest details are never exposed by visiting a generic wedding site. **Pending decision:** public website versus access through private links only.

### FR-11 — Private Photo Gallery and QR Codes

- **FR-11.1:** Let organizers upload multiple photos and view/delete/moderate submissions.
- **FR-11.2:** Allow event-wise albums or categorization of photos.
- **FR-11.3:** Create an unguessable private gallery access link and associated QR code.
- **FR-11.4:** Permit guest uploads and browsing through authorized links or QR codes without guest registration.
- **FR-11.5:** Make photo flows mobile-friendly and validate upload type/size/count to reduce abuse.
- **FR-11.6:** Restrict access so the general public or unrelated weddings cannot browse private photographs.

**Acceptance criteria:** A guest with an authorized link/QR can upload supported image files and view permitted photos; a visitor without authorized access cannot; organizers can remove inappropriate photos. **Pending decisions:** single gallery link versus unique link per guest; whether guest uploads require approval before publication.

### FR-12 — YouTube Livestream Embed

- **FR-12.1:** Let organizers add, change, or remove a YouTube livestream URL.
- **FR-12.2:** Embed the corresponding YouTube player into the wedding website when available.
- **FR-12.3:** Show an appropriate placeholder or fallback when no valid/embeddable stream is configured.
- **FR-12.4:** Ensure guest viewing does not require a Make My Marriage account.

**Acceptance criteria:** A valid, embeddable YouTube Live link renders on mobile and desktop; malformed or unavailable URLs do not break the wedding website. YouTube account/stream visibility settings remain outside this product's control.

## 7. Error Handling and Edge Cases (V1)

This section defines negative paths and boundary conditions for V1. These cases supplement the FR acceptance criteria and should become QA test cases. A proposed response does not resolve product decisions still listed in the Open Product Decisions section. Where a decision is pending, the implementation must follow the approved decision before release.

### Global application, data integrity and privacy

- **EC-001 — Invalid or missing form inputs:** Block submission, identify the affected fields, and preserve the other entered values; never create a partial record.
- **EC-002 — Repeated clicks, refreshes or network retries:** Avoid unintentionally creating duplicate weddings, tasks, expenses, invitations or uploaded file entries; report the existing successful outcome when possible.
- **EC-003 — Request timeout or temporary server failure:** Show a retryable error without displaying unconfirmed success; do not discard unsaved user input unnecessarily.
- **EC-004 — Stale data after another organizer makes changes:** Refresh/reload is sufficient; edits must not silently corrupt records. Define a safe stale-update or conflict handling strategy during technical design; real-time sync is not required.
- **EC-005 — Attempt to open another wedding's data:** Deny access on the server for records and private media, even if identifiers or URLs are modified; do not reveal sensitive details in error messages.
- **EC-006 — No records exist in a module:** Display a useful empty state with an action to create the first item, rather than showing a broken chart, an exception or fabricated data.
- **EC-007 — Unexpected application failure:** Present a nontechnical error message and retry path; log sufficient technical diagnostics privately without exposing stack traces or credentials.

### Authentication and organizer access (FR-01, FR-05)

- **EC-008 — Incorrect credentials, unknown email or expired login session:** Do not log the user in; show a safe error or reauthentication prompt without exposing account details.
- **EC-009 — Expired, invalid or reused organizer invitation:** Reject the join operation, leave existing membership unchanged, and instruct the user to request a new invitation.
- **EC-010 — Existing wedding member tries to create or join another wedding:** Block the action and direct the organizer to the wedding they already belong to.
- **EC-011 — Manager attempts to invite or remove an organizer:** Deny the operation server-side even if the Manager calls an endpoint directly.
- **EC-012 — Organizer is removed while using the app:** Revoke access to protected actions at the next authenticated request; do not permit further reads or writes to that wedding.
- **EC-013 — Admin account becomes inaccessible or an Admin removal would strand the wedding:** Protect against an adminless wedding. The exact transfer/recovery flow depends on unresolved decisions D-03 and D-10.

### Wedding events and tasks (FR-03, FR-04)

- **EC-014 — Event is created without required date/time or other mandatory details:** Validate required fields and plausible dates; show field-specific errors.
- **EC-015 — Event deletion is requested while tasks, expenses, vendors or albums refer to it:** Never silently delete or orphan dependent data; the block/unlink/archive rule must be finalized under D-09.
- **EC-016 — Event date or venue is changed after publication:** Updated information must appear in relevant organizer views and on the wedding website after the normal save/publish/refresh flow.
- **EC-017 — Task is assigned to a removed organizer or a user from another wedding:** Reject the assignee and require selection of an active organizer from the same wedding.
- **EC-018 — Task priority or status is unsupported:** Only allow Low/Medium/High priorities and To Do/In Progress/Completed statuses; reject invalid values on the server.
- **EC-019 — Task due date passes or completed task is older than its due date:** Mark only incomplete overdue tasks as overdue; a completed task must not remain in open/High-priority counts.
- **EC-020 — Task is updated or deleted from a stale browser view:** Do not accidentally restore deleted tasks or overwrite another update without a safe conflict-handling rule.

### Expense tracking (FR-06)

- **EC-021 — Amount is empty, zero, negative or nonnumeric:** Reject the expense with a clear validation message; use consistent currency/rounding rules.
- **EC-022 — Expense is accidentally submitted twice:** Avoid double-counting through safe submission handling; totals must represent actual saved expense records.
- **EC-023 — Expense is edited, deleted or linked to a different vendor/event:** Recalculate category, event, vendor and overall summaries correctly after refresh.
- **EC-024 — Associated vendor or event is deleted:** Prevent dangling references; handle unlinking/deletion consistently with the finalized record-deletion rule.
- **EC-025 — Expense amount is ambiguous between agreed cost and paid amount:** Use neutral language until D-02 is approved; do not introduce partial-payment tracking or imply a payment ledger.

### Vendor search and saved vendors (FR-07)

- **EC-026 — Location or vendor category is missing or invalid:** Prompt the organizer to provide a supported location and category before searching.
- **EC-027 — External places API returns no vendors, times out, rate-limits, or fails:** Show an appropriate no-results/retry state, keep the rest of the wedding usable, and offer manual vendor entry.
- **EC-028 — Provider omits rating, phone, website or another optional field:** Show only available business information; do not invent data or fail the entire listing.
- **EC-029 — Organizer saves the same vendor repeatedly:** Avoid accidental duplicate entries or clearly identify the already saved vendor; maintain provider attribution/storage compliance.

### Guests, invitations, email and RSVP (FR-08, FR-09)

- **EC-030 — Guest record has invalid email or negative/noninteger companion allowance:** Reject invalid input; +N must be zero or a nonnegative whole number.
- **EC-031 — Guest opens an invalid, revoked or expired invitation URL:** Show a safe link-unavailable page with organizer contact guidance; token expiry policy awaits D-11.
- **EC-032 — Guest submits more attendees than 1 + allowed companions:** Reject or request correction without modifying the confirmed response.
- **EC-033 — Guest submits RSVP again or opens the same link on another device:** Update the same invitation response according to the finalized RSVP rule; never create extra guest/invitation records.
- **EC-034 — Two submissions for the same invitation arrive close together:** Apply a consistent last-valid-update or conflict policy; the resulting attendee count must remain within the invitation limit.
- **EC-035 — An invitation is deleted or revoked after an email was sent:** Old URL must no longer authorize RSVP or reveal guest-specific data.
- **EC-036 — Invitation/reminder email delivery attempt fails or times out:** Record the send attempt accurately, offer a safe retry, and never label an unconfirmed email as delivered.
- **EC-037 — Organizer triggers reminders repeatedly or for a declined invite:** Require appropriate safeguards against accidental email spam; define reminder eligibility when D-07 is finalized.
- **EC-038 — One guest tries to see another guest's invitation or RSVP:** Restrict access to the invitation represented by the valid token; do not disclose other guests' names, emails or responses.
- **EC-039 — Organizer shares an invitation through WhatsApp:** Open a user-initiated share action only; do not send automated WhatsApp messages or imply successful delivery.

### Wedding website and YouTube livestream (FR-10, FR-12)

- **EC-040 — Organizer tries to publish with incomplete wedding information:** Show required missing fields and a sensible preview/empty-state behavior; do not publish broken page content.
- **EC-041 — Wedding website is not published, hidden or its link is invalid:** Display a clear unavailable page without exposing organizer tools or private guest data.
- **EC-042 — A visitor opens the wedding website without a personalized RSVP link:** Do not expose a universal RSVP token or other guests' data; whether the website is public depends on D-06.
- **EC-043 — YouTube URL is malformed, stream is private, embedding is disabled or stream has ended:** Keep the wedding page functioning and show an informative fallback rather than an empty or broken player.
- **EC-044 — Optional cover image or event map location is unavailable:** Render the page without that optional media or link; do not block access to the rest of the schedule.

### Private photos, upload links and QR codes (FR-11)

- **EC-045 — Gallery/QR link is invalid, revoked or not authorized:** Do not reveal private image files or uploads; show a safe access-denied/unavailable page.
- **EC-046 — Guest selects a file with unsupported type, excessive size or too many uploads:** Reject only invalid files with actionable limits; do not publish rejected content. Numeric limits depend on D-12.
- **EC-047 — Upload is interrupted or storage service fails:** Show per-file failure and safe retry; avoid partially visible or duplicate photo records.
- **EC-048 — Uploaded photo contains unsafe content or malicious payload:** Validate content server-side, limit abuse, and provide organizer moderation/removal; guest approval workflow depends on D-05.
- **EC-049 — A deleted, hidden or unapproved photo is requested through a previous file URL:** Deny access after the relevant permission/status change; private file delivery must enforce gallery permissions.
- **EC-050 — Gallery link is forwarded to someone else:** Treat it as a bearer link; explain sharing risk and support revocation. Link granularity/expiry are pending D-04 and D-11.
- **EC-051 — Gallery is empty, an album has no photos, or a QR code fails to resolve:** Display clear empty/error states and provide a normal authorized link as an alternative to scanning.

**Cross-cutting acceptance standard:** For every case above, the application must preserve wedding-level data isolation, avoid revealing private information, return a recoverable and understandable UI state where possible, and avoid recording an unsuccessful operation as successful. No real-time collaboration, in-app alerts, payment ledger, or automated WhatsApp functionality is implied.

## 8. Information Architecture

Suggested organizer navigation:

1. Dashboard
2. Wedding Events
3. Tasks
4. Expenses
5. Vendors
6. Guests & Invitations
7. Wedding Website
8. Photo Gallery
9. Livestream
10. Organizers (Admin management controls only)
11. Settings

Guest entry points are separate: personalized invitation/RSVP page, wedding website, private gallery/upload page, and livestream section. Guest pages must be responsive and should not expose organizer navigation.

## 9. High-Level Data Model (Conceptual, Not a Database Schema)

| Entity | Key relationships / responsibility |
|---|---|
| Wedding | Root workspace; couple details, title, date, location, theme, website settings. |
| Organizer Membership | One user to one wedding; Admin or Manager role and invite status. |
| Event | Belongs to wedding; optional parent for tasks, vendor associations, expenses, gallery album. |
| Task | Belongs to wedding; optional event, assigned organizer, status, due date, and priority (Low / Medium / High). |
| Expense | Belongs to wedding; amount/category and optional event/vendor. |
| Vendor | Wedding-specific saved vendor; optional source/provider reference and event associations. |
| Guest Invitation | One primary contact + companion allowance + unique access token. |
| RSVP | Response and attendee count for an invitation, scoped to wedding or event (pending). |
| Email Send Record | Invitation/reminder attempt and provider-reported send status. |
| Gallery / Album / Photo | Private wedding-owned media, event grouping, uploader type, moderation state. |
| Livestream Configuration | Wedding's YouTube URL and embed display settings. |

**Core constraint:** All reads/writes must be constrained to the active wedding; unguessable guest links must authorize only their intended guest-facing actions.

## 10. Non-Functional Requirements

### Security and privacy

- Server-side authorization, secure password handling, and secure organizer invitation token flows.
- Tenant isolation for all records, media, and search/filter endpoints.
- Secure, unguessable guest URLs; token revocation and sensible access controls.
- Private photo storage with controlled delivery; validate file types and size, apply upload limits, and mitigate abuse/malware.
- Avoid revealing invitee email addresses or RSVP information to other guests.
- Comply with applicable privacy and communications obligations for personal data and email communications; provide deletion/export approaches appropriate to the service.
- Essential backend security logs and monitoring, despite no user-facing activity log.

### Usability and accessibility

- Responsive mobile-first experience for guest pages and organizer workflows.
- Clear forms, empty states, field validation, and understandable error messages.
- Keyboard usability, adequate contrast, and semantic labels for major interfaces.
- English-language launch is a **proposal**, not a finalized language requirement.

### Reliability and operations

- Data persists correctly across sessions and users; refresh-based consistency is acceptable.
- Email send and API failures should be recoverable without corrupting invitation status.
- External places and YouTube services should fail gracefully.
- Backups, secure configuration/secrets handling, and basic monitoring for a production SaaS.
- Performance, storage quotas, upload limits, availability targets, and retention periods require engineering decisions; do not treat invented numbers as product commitments.

## 11. Scope-Level Acceptance / Definition of Done

V1 is functionally ready for launch when:

1. A new user can sign up, create a wedding, and invite a Manager who successfully joins the same workspace.
2. Admin and Manager can complete all agreed planning workflows without special permissions, and a Manager cannot manage organizers.
3. Wedding data remains inaccessible to users or links from another wedding.
4. An organizer can create several events, link tasks and expenses, assign Low/Medium/High task priorities, filter and sort tasks by priority, and see accurate dashboard totals including open High-priority tasks.
5. Nearby vendor discovery and manual vendor entry both work; vendor-linked expense totals are accurate.
6. A family invitation with +N attendees can be sent via email, opened without login, and answered within its allowed capacity.
7. Organizers can resend invitations and send email reminders; manual WhatsApp share works without background automation.
8. A wedding website can be published in a predefined responsive theme with correct event details.
9. Private photo viewing/upload works using authorized links and QR codes, with organizer moderation/delete functionality.
10. An embeddable YouTube livestream renders on the wedding website, with a safe fallback when unavailable.
11. The error-handling and edge-case scenarios in Section 7 are verified, including bad links, invalid inputs, duplicate submits, access revocation, email/vendor failures, and photo upload restrictions.
12. Open decisions in Section 14 are resolved before final build acceptance tests are frozen.

## 12. Success Measures (Proposed, Not Targets)

- **Activation:** Percentage of newly created weddings that add an event and a second organizer.
- **Planning engagement:** Weddings with tasks and expenses recorded; tasks completed by organizers, including High-priority task completion.
- **Invitation utility:** Invitations successfully sent; RSVP completion rate and time to response.
- **Guest experience:** Wedding site visits, gallery usage, successful guest photo uploads.
- **Product quality:** Signup/invite failures, email send errors, photo upload failures, and support issues.

Specific numeric goals should be decided after pilot testing; no unverified market or performance targets are assumed here.

## 13. Explicitly Out of Scope for V1

- **Accounts/permissions:** Multi-wedding accounts, planner agency dashboard, separate family workspaces, granular permissions, guest login, vendor login.
- **Planning:** Real-time sync/collaborative editing, in-app notifications, organizer chat, complex task dependencies, task activity feeds, approval workflows.
- **Finance:** Budgeting, budget alerts, private financial records, installments, partial payments, payment schedules, transaction ledger, payments, billing integrations, advanced accounting.
- **Vendors:** Direct marketplace bookings, availability booking calendar, contracts, quote comparisons, vendor dashboards, platform vendor reviews/ratings.
- **Guests/logistics:** Individual companion profiles, hotel/accommodation planning, transport, travel coordination, seating plans, venue check-in.
- **Communication:** Automated WhatsApp, SMS, push notifications, advanced invitation editor.
- **Website/media:** Drag-and-drop website builder, unlimited themes, custom HTML/CSS, advanced analytics, gift registries, facial recognition, AI photo editing, native video hosting or streaming infrastructure.
- **Advanced platform:** AI wedding assistant, advanced workflow automation, Google/Outlook calendar sync, native Android/iOS apps, offline-first operation.

## 14. Open Product Decisions — Must Be Approved

These items were not conclusively selected in the prior requirements discussion. The recommendations below are **proposals only**.

| ID | Decision needed | Proposed default | Impact |
|---|---|---|---|
| D-01 | RSVP for whole wedding or per event? | One RSVP for the entire wedding. | Guest data model, RSVP form, attendance reporting. |
| D-02 | Does an expense mean agreed cost or money actually spent? | Total agreed/recorded cost. | Expense labels, totals, financial meaning. |
| D-03 | One Admin or multiple Admins per wedding? | One Admin initially. | Team management, access recovery and handover. |
| D-04 | Single wedding gallery link or separate link per guest? | One revocable private gallery link per wedding. | Link/token model and sharing experience. |
| D-05 | Should guest uploads require moderator approval? | Yes, approve before guest-visible display. | Moderation workflow and gallery visibility. |
| D-06 | Is the general wedding website public or link-restricted? | Public event website; private RSVP and gallery. | Publishing and privacy controls. |
| D-07 | Email reminders manual, scheduled, or both? | Manual reminders first; scheduled later unless explicitly included. | Email queue, scheduling and UI. |
| D-08 | Launch language? | English first. | Content, localization, templates. |
| D-09 | Can an event be deleted when related records exist? | Block removal until links are resolved, or archive event. | Data integrity and user experience. |
| D-10 | How should Admin access be recovered/transferred? | Define a secure transfer/recovery flow before release. | Account recovery and operational support. |
| D-11 | Are guest links permanent or revocable/expiring? | Revocable; expiry strategy to be agreed. | Guest security, re-invitation, gallery longevity. |
| D-12 | What are photo upload limits and retention rules? | Define limits and retention before public launch. | Hosting cost, privacy, abuse protection. |
| D-13 | Should new tasks default to Medium priority or require an explicit selection? | Preselect Medium; organizers can change to Low or High. | Task creation UX and default values. |

## 15. Implementation Dependencies and Risks

- **Email provider:** Invitations and reminders require reliable transactional email, verified sending domain, templates, retry/error handling, and deliverability monitoring.
- **Places provider:** Local vendor search requires API credentials, cost controls, location/city selection, attribution, and compliance with provider display/storage conditions.
- **Photo storage:** Private media delivery, gallery access, moderation, quotas, file validation, and retention will influence architecture and cost.
- **YouTube:** Embedding relies on the owner configuring a livestream that permits embedding and appropriate viewing access.
- **Guest links:** Link forwarding is possible by design; privacy expectations and revocation behavior need to be communicated clearly.
- **Account model:** One user-one wedding means there must be a defined recovery/transfer path for the original Admin.
- **Name/branding:** Domain and trademark checks are separate pre-launch business tasks, not assumed complete.

## 16. Recommended Next Deliverables (After PRD Approval)

1. Resolve and sign off the open decisions in Section 14.
2. Draft screen inventory, user flows, and wireframes for organizer and guest journeys.
3. Define a detailed data model and API contracts centered on wedding isolation.
4. Decide technology stack, auth, email, external vendor search, storage, and deployment architecture.
5. Build a testable release backlog mapped to FR IDs and acceptance criteria.
6. Validate the experience with real wedding organizers before public launch.

---

**Approval note:** This document converts the previously approved V1 feature scope into testable requirements. Open decisions are intentionally separated to prevent assumptions from being mistaken for finalized product requirements.
