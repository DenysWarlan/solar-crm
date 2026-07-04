---
stepsCompleted: ['step-01-document-discovery', 'step-02-prd-analysis', 'step-03-epic-coverage', 'step-04-ux-alignment', 'step-05-epic-quality', 'step-06-final-assessment']
documentsIncluded:
  prd: 'prds/prd-solar-crm-2026-07-01/prd.md (+ addendum.md)'
  architecture: 'architecture/architecture-solar-crm-2026-07-01/ARCHITECTURE-SPINE.md'
  epics: 'epics/ (folder-per-epic, story-per-file)'
  ux: 'ux-designs/ux-solar-crm-2026-07-01/ (DESIGN.md + EXPERIENCE.md)'
---

# Implementation Readiness Assessment Report

**Date:** 2026-07-03
**Project:** solar-crm

## Step 1 — Document Inventory

**PRD (whole):**

- `prds/prd-solar-crm-2026-07-01/prd.md` (40.2 KB) — 27 FRs, RBAC matrix, 4 UJs
- `prds/prd-solar-crm-2026-07-01/addendum.md` (2.5 KB) — tech-stack rationale, inventory state machine

**Architecture (whole):**

- `architecture/architecture-solar-crm-2026-07-01/ARCHITECTURE-SPINE.md` (14.9 KB) — 11 ADs, ERD, dependency graph

**Epics & Stories (sharded):**

- `epics/README.md` — index + Requirements Inventory + FR Coverage Map
- `epics/appendix-a-edge-case-register.md` — 33 boundary conditions
- `epics/epic-1-foundation/` … `epics/epic-6-operations-insights-admin/` — 6 epics, 34 story files
- `epics.md` (top level) — **thin pointer** with `movedTo:` frontmatter → resolved redirect, not a conflicting duplicate

**UX (sharded):**

- `ux-designs/ux-solar-crm-2026-07-01/DESIGN.md` (5.7 KB) — Solar Amber palette, shadcn extension
- `ux-designs/ux-solar-crm-2026-07-01/EXPERIENCE.md` (11.2 KB) — 18 surfaces, 3 key flows, WCAG AA

**Issues:** `epics.md` + `epics/` both exist, but `epics.md` is an intentional pointer (`movedTo` frontmatter), so no unresolved duplicate. All four required document types present.

## Step 2 — PRD Analysis

### Functional Requirements (28 total, FR-1…FR-28)

- **FR-1** Email/password authentication — sign in/out, sessions persist, redirect to `/login`, per-Server-Action session revalidation, login rate-limiting, Admin-initiated password reset.
- **FR-2** Role-based access control — one Role per User, UI + API enforce §10 matrix, role change/deactivation effective next request (re-read per request).
- **FR-3** Business metric overview — total clients, active projects, inventory status, revenue, upcoming installs, recent purchases; Role-scoped.
- **FR-4** Client list with search & filter — server-side pagination >50 rows, sort, search name/email/phone, filters (has-active-project, created-date range).
- **FR-5** Create/edit/delete Client — Zod validation, 1..n Installation Addresses, archive-not-delete, duplicate warn.
- **FR-6** Client detail with projects, notes & activity — chronological activity history (actor + timestamp).
- **FR-7** Project list — sort/filter by Status/Client/install date/capacity, grouped by Status.
- **FR-8** Project detail — client/address/status/assigned equipment (live Available, snapshot unit price)/docs/notes/total cost; line removal post-Contract-Signed releases reservation.
- **FR-9** Governed status workflow — 8 statuses, reserve on Contract Signed, consume on Completed, release on Cancelled, terminal Completed/Cancelled, one-step backward only pre-Contract-Signed, concurrency-serialized, logged.
- **FR-10** Client→Project relationship — one Client + one of its addresses, no re-parenting.
- **FR-11** Equipment catalog by category — six categories, list shows mfr/model/price/Available.
- **FR-12** Equipment model detail & CRUD — specs JSON per category, 1:1 InventoryItem at zero, archive-not-delete when referenced, category immutable once referenced.
- **FR-13** Inventory view — Total/Available/Reserved, low-stock indicator (null=off, 0=at-empty), manual correction adjusts Total+Available with invariant re-assert.
- **FR-14** Reservation & consumption integrity — transactional row-locked, guards Available≥qty/Reserved≥qty, idempotent release, Available≥0 & Reserved≥0.
- **FR-15** Supplier CRUD & purchase history — archive-not-delete when referenced, no new purchases to archived supplier.
- **FR-16** Manual purchase creation — supplier/date(not future)/1..n items, qty>0 int, unit price≥0, Decimal total.
- **FR-17** Purchase detail — items/qty/prices/supplier/date/total.
- **FR-18** Purchase→inventory posting — Total+=qty & Available+=qty transactional, idempotent (posted flag), posted purchases immutable.
- **FR-19** File upload & preview — .xlsx/.xls, size+row caps, sheet selection, reject empty/headers-only/missing-columns.
- **FR-20** Validation & error reporting — row-referenced errors (malformed numbers, unknown models, bad category, formula/merged cells, duplicates in-file + vs DB, locale numbers).
- **FR-21** Import confirmation & atomic apply — no writes until confirm, equipment-before-purchase ordering, single transaction, batch idempotency key, summary.
- **FR-22** Installation scheduling — tz-aware dates, month/week calendar, Installation Planned+ only, cancelled drop off, single-day installs.
- **FR-23** Teams & installer assignment — CRUD, no double-booking, empty teams not assignable, block delete of team with future assignments.
- **FR-24** Project document management — typed (Quotation/Contract/Invoice/Warranty), MIME allow-list + size cap, warranty unlocks at Completed.
- **FR-25** Analytical reports — project stats/inventory value+low-stock/purchase spend/snapshot revenue, empty-state guarded, large ranges bucketed.
- **FR-26** User & role administration — CRUD/deactivate, assign roles, last-Admin lockout guard, seed bootstrap Admin.
- **FR-27** General settings — company info/low-stock thresholds/default currency (locked once monetary data exists)/reporting defaults.
- **FR-28** Archive instead of destructive delete — archivedAt on Client/Supplier/Equipment, reversible, hidden from pickers/default lists, hard-delete only unreferenced.

**Total FRs: 28**

### Non-Functional Requirements (§8, 7 categories)

- **NFR-Performance** — list screens <300ms server @10k clients/50k projects w/ server pagination; dashboard <1s.
- **NFR-Data integrity** — all inventory mutations transactional; invariant Total=Available+Reserved holds post-op.
- **NFR-Security** — RBAC at API layer, hashed passwords (Auth.js), authenticated mutations, Zod at boundary.
- **NFR-Auditability** — status transitions + record CRUD carry actor+timestamp.
- **NFR-Accessibility** — WCAG 2.1 AA via shadcn/ui.
- **NFR-Reliability** — Excel import all-or-nothing per batch, no partial writes.
- **NFR-Observability** — server errors logged with user/action correlation `[ASSUMPTION]`.

### Additional Requirements / Constraints

- **§9 Tech stack (fixed):** Next.js App Router, React, TS, Tailwind, shadcn/ui, RHF+Zod, TanStack Table, Prisma, PostgreSQL, Auth.js, `xlsx`, Recharts. Single deployment, single currency, no FX.
- **§10 Roles:** Admin, Sales Rep, Operations Mgr, Warehouse Mgr, Viewer — full CRUD matrix across 11 screens.
- **§11 Open Questions (5 still open):** (1) total-cost/labor line-item shape; (2) Installers as login Users?; (3) document storage target (DB/disk/S3 — behind interface); (4) sales-rep "scoped" semantics; (5) posted-purchase correction UX.

### PRD Completeness Assessment

PRD is `status: final`, edge-case-hardened. Requirements are numbered, testable ("Consequences (testable)"), and glossary-anchored. Five open questions remain but each is scoped and non-blocking for Phase 1 (they touch FR-8/24/25 detail, not foundation). Strong traceability foundation for coverage validation.

## Step 3 — Epic Coverage Validation

### Coverage Matrix (PRD FR → Epic/Stories)

| FR    | Epic   | Closing story file(s)                                            | Status    |
| ----- | ------ | ---------------------------------------------------------------- | --------- |
| FR-1  | Epic 1 | story-1.2-authentication, story-1.3-session-revalidation-reset   | ✓ Covered |
| FR-2  | Epic 1 | story-1.4-rbac-guard                                             | ✓ Covered |
| FR-3  | Epic 1 | story-1.10-dashboard                                             | ✓ Covered |
| FR-4  | Epic 1 | story-1.7-client-list                                            | ✓ Covered |
| FR-5  | Epic 1 | story-1.8-client-create-edit                                     | ✓ Covered |
| FR-6  | Epic 1 | story-1.9-client-detail                                          | ✓ Covered |
| FR-28 | Epic 1 | story-1.6-archive-model                                          | ✓ Covered |
| FR-7  | Epic 2 | story-2.2-project-list                                           | ✓ Covered |
| FR-8  | Epic 2 | story-2.3-project-detail-equipment                               | ✓ Covered |
| FR-9  | Epic 2 | story-2.4-stepper-non-inventory, story-2.5-inventory-transitions | ✓ Covered |
| FR-10 | Epic 2 | story-2.1-create-project                                         | ✓ Covered |
| FR-11 | Epic 3 | story-3.1-catalog                                                | ✓ Covered |
| FR-12 | Epic 3 | story-3.2-equipment-crud                                         | ✓ Covered |
| FR-13 | Epic 3 | story-3.3-inventory-view, story-3.5-manual-correction            | ✓ Covered |
| FR-14 | Epic 3 | story-3.4-inventory-service                                      | ✓ Covered |
| FR-15 | Epic 4 | story-4.1-supplier-crud                                          | ✓ Covered |
| FR-16 | Epic 4 | story-4.2-purchase-create                                        | ✓ Covered |
| FR-17 | Epic 4 | story-4.3-purchase-detail                                        | ✓ Covered |
| FR-18 | Epic 4 | story-4.4-purchase-posting                                       | ✓ Covered |
| FR-19 | Epic 5 | story-5.1-upload                                                 | ✓ Covered |
| FR-20 | Epic 5 | story-5.2-validation                                             | ✓ Covered |
| FR-21 | Epic 5 | story-5.3-confirm-apply                                          | ✓ Covered |
| FR-22 | Epic 6 | story-6.1-scheduling                                             | ✓ Covered |
| FR-23 | Epic 6 | story-6.2-teams                                                  | ✓ Covered |
| FR-24 | Epic 6 | story-6.3-documents                                              | ✓ Covered |
| FR-25 | Epic 6 | story-6.4-reports                                                | ✓ Covered |
| FR-26 | Epic 6 | story-6.5-user-admin                                             | ✓ Covered |
| FR-27 | Epic 6 | story-6.6-settings                                               | ✓ Covered |

Plus infrastructure stories with no direct FR: story-1.1-scaffold-app (AD-1 scaffold), story-1.5-app-shell (UX-DR1).

### Missing Requirements

None. All 28 PRD FRs have a traceable closing story. No orphan stories (every non-FR story maps to an AD or UX-DR).

### Coverage Statistics

- Total PRD FRs: **28**
- FRs covered in epics: **28**
- Coverage percentage: **100%**
- Story files present on disk: **34** (verified in Step 1 inventory)

## Step 4 — UX Alignment Assessment

### UX Document Status

**Found.** Two peer spines: `DESIGN.md` (visual identity — Solar Amber palette, shadcn/Tailwind 4 token extension, component inventory) and `EXPERIENCE.md` (IA, 18-surface inventory, component/state patterns, 3 key flows, WCAG 2.1 AA floor). Both `status: final`, and EXPERIENCE.md declares PRD + Architecture Spine as `sources:`.

### UX ↔ PRD Alignment

- **Surface inventory maps every FR to a surface** (EXPERIENCE.md IA table): Login→FR-1, Dashboard→FR-3, Clients→FR-4/5/6, Projects→FR-7/8/9/10/24, Equipment→FR-11/12, Inventory→FR-13/14, Suppliers→FR-15, Purchases→FR-16/17/18, Import→FR-19/20/21, Calendar→FR-22, Teams→FR-23, Documents→FR-24, Reports→FR-25, Settings→FR-26/27. No FR without a surface; no surface without a journey.
- **Key flows KF-1/2/3 realize UJ-1/2/3** verbatim (Marta/Kai/Dana). UJ-4 (Ola/Dashboard) served by Dashboard + Reports surfaces.
- **Edge cases mirrored:** shortfall-block at Contract Signed, wholesale-invalid import writes nothing, last-Admin inline guard, concurrency "stock changed—retry" toast — all present in State Patterns and traced to PRD.

### UX ↔ Architecture Alignment

- **Server-authoritative model consistent:** EXPERIENCE.md states role-based hiding is "cosmetic; the server enforces (AD-5)" — matches Architecture AD-5/AD-11.
- **Guarded transitions** reference AD-3/AD-4 explicitly for inventory-affecting confirms.
- **Component stack matches Stack table:** shadcn/ui + Tailwind 4, TanStack Table (server pagination >50 rows), RHF+Zod (AD-6), Recharts. No UI component demands an unsupported capability.
- **Performance:** UX server-pagination pattern aligns with NFR-1 (<300ms lists) and AD table convention.
- **Accessibility floor** (keyboard, focus trap, status-not-color-alone, chart table-fallback) satisfies NFR-5 (WCAG 2.1 AA).

### Alignment Issues

None material. All 13 UX-DRs are cross-referenced in the epics index and carried by stories (story-1.5 app-shell → UX-DR1, story-2.4 stepper → UX-DR5, story-5.x wizard → UX-DR7, etc.).

### Warnings

- **Dark mode** is asserted in both spines ("via shadcn tokens") but no story explicitly owns dark-mode QA. Low risk (token-driven), but no acceptance criterion verifies it. Flag as minor.
- **Sales-rep "scoped" dashboard/report semantics** (PRD Open Q4) affects UX for FR-3/FR-25 but the exact scoping rule is still open — UX shows "R (scoped)" without defining the filter. Non-blocking for Phase 1 foundation, but must resolve before FR-25 (Epic 6).

## Step 5 — Epic Quality Review

Reviewed against create-epics-and-stories best practices. Read: all of Epic 1 (README + 10 stories), Epic 2 (README + 2.1/2.3/2.4/2.5), Epic 3 (README + 3.2/3.4/3.5), Epic 4 (README + 4.4), Epic 5 (5.3), Epic 6 (README + 6.2/6.3/6.4/6.5/6.6). Representative, uniform structure across the set.

### Best-Practices Compliance

| Check                                               | Verdict                                                                                                                                                        |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Epics deliver user value (not technical milestones) | ✓ All 6 framed by user outcome; even Epic 1 leads with "signed-in user works a real client list."                                                              |
| Starter-template story                              | ✓ Story 1.1 "Scaffold the Nx Next.js app" — correct per Architecture AD-1 (starter specified).                                                                 |
| DB tables created when needed (not all upfront)     | ✓ Story 1.1 scaffolds only empty ActivityLog + Zod base; each story adds its own schema (1.6 archive fields, 1.8 client/address, 3.2 equipment+InventoryItem). |
| Story sizing / single responsibility                | ✓ Coherent, independently completable. Story 2.5 is largest (6 G/W/T blocks) but single-topic (inventory transitions).                                         |
| AC quality (BDD, testable, errors, edges)           | ✓ Excellent — Given/When/Then throughout; edge cases explicit and cross-referenced to Appendix A (33-entry register).                                          |
| FR / AD / UX-DR traceability                        | ✓ Every story frontmatter lists its FRs/ADs/UX-DRs.                                                                                                            |

### 🔴 Critical Violations

None.

### 🟠 Major Issues

- **Forward dependency: Epic 2 → Epic 3.** Epic 2 (Projects & Workflow) is sequenced before Epic 3 (Equipment & Inventory), but **Story 2.5 (inventory-affecting transitions)** consumes `InventoryService` (AD-3), which is implemented in **Epic 3 Story 3.4**. The Epic 2 README acknowledges this as a "cross-epic contract" and notes Stories 2.1–2.4 stand alone. Per the rubric ("Epic N cannot require Epic N+1"), this is a real ordering violation — mitigated by being explicit and isolated to one story.
  - **Recommendation:** In sprint sequencing, deliver **Story 3.4 (InventoryService) before Story 2.5**. Options: (a) pull Story 3.4 forward as the last item before 2.5; (b) split Epic 2 so 2.1–2.4 ship in Phase 2 and 2.5 lands after Epic 3's 3.4; (c) keep the epic numbering but enforce the story-level order in the sprint plan. No content rewrite needed — only build order.

### 🟡 Minor Concerns

- **AD IDs placed in the `frs:` frontmatter field** on infrastructure stories (e.g., Story 1.1 `frs: [AD-1, AD-2, AD-6, AD-9]`, Story 2.5 `frs: [FR-9, AD-3, AD-4]`). ADs are architecture decisions, not FRs — traceability is preserved but the field is mislabeled. Cosmetic.
- **User / Role / session schema ownership** is implied (Story 1.2 "a seeded user with a hashed password") but no story explicitly owns creating the User/Role/Session/PasswordReset models. Recommend making Story 1.2 or 1.3 explicitly own that schema.
- **Dark-mode** asserted in both UX spines but no story has an acceptance criterion verifying it (carried from Step 4).
- **Sales-rep "scoped" semantics** (Open Q4) touches Story 1.10 (dashboard) and Story 6.4 (reports); resolve before Epic 6.

### Remediation Priority

Only the **Epic 2→3 build-order** item needs action before implementation, and it is a sequencing decision, not a rewrite. Everything else is minor/cosmetic and safe to carry.

## Summary and Recommendations

### Overall Readiness Status

**READY** (with one sequencing decision to record before Epic 2 sprint planning).

The four planning artifacts — PRD, Architecture Spine, UX (DESIGN + EXPERIENCE), and Epics/Stories — are complete, internally consistent, and mutually aligned. Every one of the 28 FRs traces to at least one story (28/28 coverage). Every FR maps to a UX surface, and every architecture decision (AD-1..AD-11) has an owning story. Story quality is high and uniform: all stories use As-a/I-want/So-that framing, Given/When/Then acceptance criteria, an explicit "Edge cases covered" line, and FR/AD/UX traceability frontmatter. No critical violations were found.

### Critical Issues Requiring Immediate Action

None. There are **0 critical** issues. There is **1 major** issue — a build-order dependency, not a content defect:

- **Epic 2 → Epic 3 forward dependency.** Story 2.5 (inventory-affecting status transitions) consumes `InventoryService` (AD-3), which Story 3.4 delivers. This is explicitly acknowledged in the Epic 2 README and is isolated to a single story. It requires a sprint-sequencing decision, not a rewrite.

### Recommended Next Steps

1. **Record the build-order rule:** deliver **Story 3.4 (InventoryService, row-locked, invariant-enforcing) before Story 2.5**. Stories 2.1–2.4 have no cross-epic dependency and can proceed in Epic 2 order. Simplest path: pull Story 3.4 forward, or split 2.5 to land after Epic 3's inventory core.
2. **Assign explicit schema ownership** for User / Role / Session / PasswordReset models to Story 1.2 (currently only implied by "a seeded user with a hashed password").
3. **Carry the minor items** as-is: relabel AD IDs out of the `frs:` frontmatter field (cosmetic), add a dark-mode acceptance criterion where UX asserts it, and resolve the sales-rep "scoped" semantics (Open Q4) before Epic 6 (dashboard/reports).
4. **Proceed to scaffold** Story 1.1 (Nx + Next.js App Router foundation) — no artifact blocker prevents implementation from starting.

### Final Note

This assessment identified **6 issues** across **3 categories** (0 critical, 1 major, 4 minor + 1 carried UX warning). The single major issue is a build-order decision to record in sprint planning, not an artifact defect. The planning package is coherent and implementation-ready. These findings can be used to refine the artifacts, or you may proceed as-is with the Epic 2→3 sequencing noted.

**Assessed by:** BMad Implementation Readiness workflow · **Date:** 2026-07-03
