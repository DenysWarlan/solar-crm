---
stepsCompleted: ['step-01-validate-prerequisites', 'step-02-design-epics', 'step-03-create-stories', 'step-04-final-validation']
inputDocuments:
  - '_bmad-output/planning-artifacts/prds/prd-solar-crm-2026-07-01/prd.md'
  - '_bmad-output/planning-artifacts/prds/prd-solar-crm-2026-07-01/addendum.md'
  - '_bmad-output/planning-artifacts/architecture/architecture-solar-crm-2026-07-01/ARCHITECTURE-SPINE.md'
  - '_bmad-output/planning-artifacts/ux-designs/ux-solar-crm-2026-07-01/DESIGN.md'
  - '_bmad-output/planning-artifacts/ux-designs/ux-solar-crm-2026-07-01/EXPERIENCE.md'
---

# Solar Installation CRM - Epic Breakdown

## Overview

This document set decomposes the PRD (FR-1..FR-28, NFRs), the Architecture Spine (AD-1..AD-11), and the UX contract (DESIGN.md + EXPERIENCE.md) into implementable stories for the Developer agent. Epics map 1:1 to the PRD's six MVP phases; Epic 1 also carries the Nx/Next.js scaffolding and the cross-cutting Archive model.

Each epic lives in its own folder with a `README.md` (epic goal + coverage) and one file per story.

| Epic                                        | Folder                                                                            | FRs               |
| ------------------------------------------- | --------------------------------------------------------------------------------- | ----------------- |
| 1 — Foundation: Access, Shell & Client Book | [`epic-1-foundation/`](epic-1-foundation/README.md)                               | FR-1..FR-6, FR-28 |
| 2 — Projects & Governed Workflow            | [`epic-2-projects-workflow/`](epic-2-projects-workflow/README.md)                 | FR-7..FR-10       |
| 3 — Equipment Catalog & Inventory Integrity | [`epic-3-equipment-inventory/`](epic-3-equipment-inventory/README.md)             | FR-11..FR-14      |
| 4 — Suppliers & Purchases                   | [`epic-4-suppliers-purchases/`](epic-4-suppliers-purchases/README.md)             | FR-15..FR-18      |
| 5 — Excel Bulk Import                       | [`epic-5-excel-import/`](epic-5-excel-import/README.md)                           | FR-19..FR-21      |
| 6 — Operations, Insights & Administration   | [`epic-6-operations-insights-admin/`](epic-6-operations-insights-admin/README.md) | FR-22..FR-27      |

Cross-cutting: [Requirements Inventory](#requirements-inventory) · [FR Coverage Map](#fr-coverage-map) · [Appendix A — Edge-Case Register](appendix-a-edge-case-register.md)

## Requirements Inventory

### Functional Requirements

FR-1: Email/password authentication (Auth.js) with session persistence, per-action session revalidation, login rate-limiting, Admin-initiated password reset.
FR-2: Role-based access control — one Role per User; UI + API enforce the §10 permission matrix; role change effective next request.
FR-3: Dashboard business overview — total clients, active projects, inventory status, revenue, upcoming installations, recent purchases; role-scoped; tz-correct.
FR-4: Client list with server-side pagination, sort, search (name/email/phone) and filters.
FR-5: Create/edit Client with 1..n Installation Addresses; validated (Zod); archive instead of destructive delete; duplicate warn.
FR-6: Client detail — contact, addresses, related projects, notes, chronological activity history (actor+timestamp).
FR-7: Project list — sortable/filterable by Status, Client, install date, capacity; grouped by Status.
FR-8: Project detail — client info, address, status, assigned equipment (live availability, snapshot unit price), documents, notes; total cost.
FR-9: Governed status workflow — valid transitions only; reserve on Contract Signed, consume on Completed, release on Cancelled; terminal Completed/Cancelled; concurrency-serialized; logged.
FR-10: Client→Project relationship — project belongs to one client + one of its addresses; no re-parenting.
FR-11: Equipment catalog browsable/filterable by the six Equipment Categories.
FR-12: Equipment model CRUD — manufacturer/model/specs(JSON per category)/warranty/price; creates 1:1 InventoryItem at zero; archive-not-delete when referenced; category immutable once referenced.
FR-13: Inventory view — Total/Available/Reserved per model, low-stock indicator; manual correction adjusts Total+Available with invariant re-assert.
FR-14: Reservation & consumption integrity — transactional, row-locked; Available≥0 and Reserved≥0; idempotent release.
FR-15: Supplier CRUD + purchase history; archive-not-delete when referenced; no purchases to archived supplier.
FR-16: Manual purchase creation — supplier, date (not future), 1..n Purchase Items (equipment, qty>0, unit price≥0, snapshot).
FR-17: Purchase detail — items, quantities, unit prices, supplier, date, total.
FR-18: Purchase → inventory posting — Total+=qty, Available+=qty transactionally; idempotent (no double-post); posted purchases immutable.
FR-19: Excel upload & preview — .xlsx/.xls, size+row caps, sheet selection, reject empty/headers-only/missing-columns.
FR-20: Validation & row-referenced error report — malformed numbers, unknown models, bad category, formula/merged cells, duplicates (in-file + vs DB), locale numbers.
FR-21: Import confirmation & atomic apply — no writes until confirm; equipment-before-purchase ordering; single transaction; batch idempotency key; summary.
FR-22: Installation scheduling — schedule schedulable projects on tz-aware dates; month/week calendar; cancelled projects drop off calendar; single-day installs.
FR-23: Teams & installer assignment — CRUD teams/installers; no double-booking; empty teams not assignable; block delete of team with future assignments.
FR-24: Project document management — upload/categorize (Quotation/Contract/Invoice/Warranty) with type allow-list + size cap; warranty unlocks at Completed.
FR-25: Analytical reports — project stats, inventory value/low-stock, purchase spend, revenue (snapshot-based); empty-state guarded; large ranges bucketed.
FR-26: User & role administration — Admin CRUD/deactivate users, assign roles; last-Admin lockout guard; seed bootstrap Admin.
FR-27: General settings — company info, low-stock thresholds, default currency (locked once monetary data exists), reporting defaults.
FR-28: Archive-over-delete (cross-cutting) — archivedAt on Client/Supplier/Equipment; reversible; hidden from pickers/default lists; hard-delete only for unreferenced.

### NonFunctional Requirements

NFR-1 (Performance): list screens <300ms server at 10k clients/50k projects (server-side pagination); dashboard aggregates <1s.
NFR-2 (Data integrity): all inventory mutations transactional; Total=Available+Reserved holds after every op.
NFR-3 (Security): RBAC enforced at API layer not just UI; hashed passwords; all mutations authenticated; Zod boundary validation.
NFR-4 (Auditability): status transitions and record CRUD carry actor+timestamp.
NFR-5 (Accessibility): WCAG 2.1 AA (keyboard nav, labels, contrast, status-not-by-color-alone) via shadcn/ui.
NFR-6 (Reliability): Excel import all-or-nothing per confirmed batch; no partial writes.
NFR-7 (Observability): server errors logged with user/action correlation.

### Additional Requirements

- STARTER/SCAFFOLD: The app is a **new Nx-managed Next.js app** (`@nx/next`) inside the existing Nx 23 workspace (React 19 pinned). Not a standalone repo. Epic 1 Story 1 scaffolds it via `nx g @nx/next:app solar-crm`. (Architecture AD-1)
- AD-2: Layered dependency direction — UI → Server Action → domain service → Prisma; UI never imports Prisma.
- AD-3: InventoryService is sole owner of stock; row-locked transactions; three invariants.
- AD-4: ProjectWorkflowService is the only mutator of Project.status; validates graph + side-effects + activity log in one tx.
- AD-5: requireRole() server-side guard on every action from a single permission matrix.
- AD-6: One Zod schema per entity, shared client+server; server re-validates.
- AD-7: Excel import parse-then-apply, atomic, ordered, idempotent.
- AD-8: Money as Decimal; snapshot unit prices; currency locked once data exists.
- AD-9: ActivityLog written in the same tx as the change.
- AD-10: Archive-over-delete with onDelete:Restrict.
- AD-11: Per-request session + RBAC re-check; last-Admin guard.
- Prisma + PostgreSQL 16; Auth.js (next-auth 5); document storage behind a swappable interface (backend TBD — Open Q3).

### UX Design Requirements

UX-DR1: App shell — fixed collapsible left sidebar (role-filtered nav grouped Overview/Sales/Warehouse/Operations/Insights/Admin) + sticky top bar (global search, user/role menu).
UX-DR2: Design tokens — solar-amber primary (#F59E0B) + slate neutrals on shadcn/Tailwind; status color semantics (green/amber/red/muted) used identically everywhere; dark mode via shadcn tokens.
UX-DR3: List-page pattern — header+primary action, filter/search bar, TanStack Table (server pagination, sortable, sticky header, 44px rows, right-aligned numerics), row→detail.
UX-DR4: Detail-page pattern — header (name+status badge+action menu), tab strip, tabbed content; edit via right Sheet.
UX-DR5: Project status stepper — 8-node horizontal stepper; backward one-step only before Contract Signed; terminal Completed/Cancelled; guarded transitions.
UX-DR6: Assigned-equipment picker — live Available inline, running total at snapshot price, over-available warning, archived excluded.
UX-DR7: Import wizard — Upload (sheet select + duplicate policy) → Preview & Validate (row-referenced errors) → Confirm (disabled until resolved / valid-only).
UX-DR8: State patterns — loading skeletons, guided empty states, inline+toast errors, low-stock badges, concurrency "stock changed—retry" toast, last-Admin inline guard.
UX-DR9: Metric card — label + large tabular number + trend sparkline (Recharts), clickable to underlying list/report.
UX-DR10: Archive UX — Delete→Archive switch when referenced; "Archived" badges; "Include archived" filter toggle; unarchive from detail.
UX-DR11: Multi-address Client form — Installation Addresses section (1..n) inline; Project address picker limited to that client's addresses.
UX-DR12: Calendar — month/week; drag planned project onto date; event popover to assign team; double-booking flagged.
UX-DR13: Accessibility floor — full keyboard operability, focus trap in Dialog/Sheet, sortable-header announce, labels+aria-describedby errors, chart table-fallback.

## FR Coverage Map

FR-1: Epic 1 — Email/password auth, sessions, rate-limit, admin password reset.
FR-2: Epic 1 — RBAC role-per-user; UI + API enforce permission matrix.
FR-3: Epic 1 — Role-scoped dashboard business-overview metrics.
FR-4: Epic 1 — Client list: server pagination, sort, search, filters.
FR-5: Epic 1 — Client create/edit with 1..n addresses; archive-not-delete.
FR-6: Epic 1 — Client detail: contact, addresses, projects, notes, activity history.
FR-28: Epic 1 — Archive-over-delete cross-cutting model (Client/Supplier/Equipment).
FR-7: Epic 2 — Project list: sort/filter, grouped by status.
FR-8: Epic 2 — Project detail: client/address/status/equipment/docs/notes/total cost.
FR-9: Epic 2 — Governed status workflow with reserve/consume/release side-effects.
FR-10: Epic 2 — Client→Project binding; one client + one address; no re-parenting.
FR-11: Epic 3 — Equipment catalog browsable/filterable by six categories.
FR-12: Epic 3 — Equipment model CRUD; 1:1 InventoryItem; archive/category-lock.
FR-13: Epic 3 — Inventory view: Total/Available/Reserved, low-stock, manual correction.
FR-14: Epic 3 — Reservation/consumption integrity: transactional, row-locked, idempotent.
FR-15: Epic 4 — Supplier CRUD + purchase history; archive-not-delete.
FR-16: Epic 4 — Manual purchase creation with 1..n items, snapshot prices.
FR-17: Epic 4 — Purchase detail: items, quantities, prices, supplier, date, total.
FR-18: Epic 4 — Purchase→inventory posting, transactional + idempotent, immutable once posted.
FR-19: Epic 5 — Excel upload & preview: format/size/row caps, sheet select, early reject.
FR-20: Epic 5 — Validation & row-referenced error report.
FR-21: Epic 5 — Import confirmation & atomic ordered idempotent apply.
FR-22: Epic 6 — Installation scheduling on tz-aware dates; month/week calendar.
FR-23: Epic 6 — Teams & installer assignment; no double-booking.
FR-24: Epic 6 — Project document management, typed, warranty unlock at Completed.
FR-25: Epic 6 — Analytical reports (projects, inventory, spend, revenue).
FR-26: Epic 6 — User & role administration; last-Admin guard; seed bootstrap Admin.
FR-27: Epic 6 — General settings; low-stock thresholds; currency lock.
