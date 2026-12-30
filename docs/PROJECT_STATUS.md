# Make My Marriage — Project Status

This document tracks what has been implemented in the repository. It is a progress record, not a replacement for the product, API, architecture, or database design documents. A feature is marked delivered only when its code is present; sample UI content does not count as a working product workflow.

## Delivered

### Foundation scaffold — `2cf2536`

- Set up the Next.js App Router application with strict TypeScript, Tailwind CSS, ESLint, Prettier, Vitest, and CI configuration.
- Added environment validation, a MongoDB connection helper, API response and error helpers, structured logging, and shared Zod primitives.
- Added three smoke tests for email and local-date validation.
- Added the approved product, system, API, and database design documents.

**Scope:** These are foundations for later features. The scaffold does not yet provide organizer authentication, database models, REST route handlers, or working wedding-planning flows.

### Public homepage — `a0edf90`

- Replaced the scaffold landing page with a responsive marketing homepage for wedding planning, family collaboration, guests, wedding websites, privacy, and sharing.
- Added a mobile navigation menu, accessible page landmarks and controls, reusable homepage preview components, and locally bundled Manrope and Newsreader fonts.
- Added fictional, labeled sample previews for the workspace, events, tasks, costs, guests, invitations, and wedding website.

**Scope:** The previews use static sample data. The homepage links to registration and sign-in, but those routes and the workflows shown in the previews are not implemented yet.

## Validation

For the homepage commit, formatting, lint, type checking, and the three smoke tests passed. A production build passed with Next.js's webpack builder. The default Turbopack build could not complete in the execution environment because its CSS processing attempted to bind a local port and received `Operation not permitted`.

## Updating this file

Add an entry under **Delivered** whenever a new feature or meaningful project capability is implemented. Describe what works, identify any sample or unfinished behavior, and record the relevant commit when available. Update the validation note when checks for that feature are run. Keep this file aligned with the code in the same change.
