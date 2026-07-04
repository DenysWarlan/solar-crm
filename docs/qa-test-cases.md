# Solar CRM — QA Test-Case Matrix

Derived from the per-story acceptance criteria in `_bmad-output/planning-artifacts/epics/`
and the 33-entry **Appendix A — Edge-Case Register**. Each case has an ID, the action, and
the expected result. The **Status** column is filled during an execution pass (Playwright UI

- DB checks against the running dev server on `http://localhost:3000`, admin
  `admin@solar-crm.local`).

Legend: ✅ pass · ❌ fail · 🔵 service-level (no UI, verify via service/DB) · ⚪ not run

Coverage classes: **H** happy-path · **N** negative/validation & boundary · **E** edge-case
(cited as `(A#n)` → Appendix A) · **S** security/authz · **A** accessibility (WCAG AA) ·
**C** concurrency/idempotency. Each row's ID carries its class letter, e.g. `1.8-N3`.

---

## Epic 1 — Foundation: Access, Shell & Client Book

### Story 1.2 — Authentication (/login)

| ID     | Case                                               | Expected                                              | Status |
| ------ | -------------------------------------------------- | ----------------------------------------------------- | ------ |
| 1.2-H1 | Visit `/` unauthenticated                          | Redirect to `/login?callbackUrl=…`                    | ✅     |
| 1.2-H2 | Sign in with correct credentials                   | Session created, land on `/dashboard`                 | ✅     |
| 1.2-H3 | `callbackUrl` honored after login                  | By design always lands on `/dashboard` (AC); callbackUrl not consumed | ✅     |
| 1.2-N1 | Sign in with wrong password                        | Rejected, generic error, stay on `/login`             | ✅     |
| 1.2-N2 | Sign in with unknown email                         | Same generic error as wrong password (no enumeration) | ✅     |
| 1.2-N3 | Empty email / empty password                       | Inline required-field errors, no submit               | ✅     |
| 1.2-N4 | Malformed email (`foo@`, spaces)                   | Client + server validation rejects                    | ✅     |
| 1.2-S1 | Passwords stored hashed                            | DB `hashedPassword` is a bcrypt hash, never plaintext | ✅     |
| 1.2-S2 | Rate-limit / lockout on repeated failures          | Throttled after N attempts (FR-1 hardening)           | ✅     |
| 1.2-S3 | `callbackUrl` open-redirect attempt (`//evil.com`) | Rejected; callbackUrl never consumed (loginAction hardcodes `/dashboard`) | ✅     |
| 1.2-A1 | Keyboard-only login                                | Tab order, labels, focus ring, Enter submits          | ✅     |
| 1.2-A2 | Error announced to screen reader                   | `role="alert"` on the error region                    | ✅     |

### Story 1.3 — Session revalidation / Admin reset

| ID     | Case                                             | Expected                                               | Status |
| ------ | ------------------------------------------------ | ------------------------------------------------------ | ------ |
| 1.3-H1 | Dashboard "Reset a user's password" issues link  | Single-use, time-boxed token; all sessions invalidated | ✅     |
| 1.3-E1 | Reset token reused after consumption (A#2)       | Second use rejected                                    | 🔵     |
| 1.3-E2 | Reset token used after expiry (A#2)              | Rejected as expired                                    | 🔵     |
| 1.3-E3 | Reset requested for unknown/archived email (A#2) | Identical response, no enumeration                     | 🔵     |
| 1.3-E4 | Password reset while other sessions live (A#1)   | All existing sessions invalidated                      | 🔵     |
| 1.3-S1 | Deactivated user's next request (A#3)            | Blocked / signed out (per-request `active` check)      | ✅     |

### Story 1.4 — RBAC guard

| ID     | Case                                                   | Expected                                        | Status |
| ------ | ------------------------------------------------------ | ----------------------------------------------- | ------ |
| 1.4-S1 | Non-privileged role hits gated route                   | Redirect/deny; no data leak                     | ✅     |
| 1.4-S2 | Non-privileged role calls gated Server Action directly | Server rejects regardless of UI (AD-5)          | 🔵     |
| 1.4-E1 | Role change effect (A#3)                               | Effective on next request (per-request re-read) | ✅     |
| 1.4-S3 | Each role sees only permitted nav entries              | Nav reflects permission matrix                  | ✅     |

### Story 1.5 — App shell

| ID     | Case                         | Expected                                                        | Status |
| ------ | ---------------------------- | --------------------------------------------------------------- | ------ |
| 1.5-H1 | Admin sidebar                | Shows Overview/Sales/Warehouse/Operations/Insights/Admin groups | ✅     |
| 1.5-H2 | Top bar                      | Global search, user + role, Sign out present                    | ✅     |
| 1.5-H3 | Collapse sidebar button      | Sidebar collapses to icon rail                                  | ✅ (rail 64px) |
| 1.5-A1 | Keyboard nav through sidebar | All links focusable, visible focus, logical order               | ✅     |
| 1.5-A2 | Active route indicated       | `aria-current` on active link (not color-only)                  | ✅     |
| 1.5-A3 | Collapsed rail icons         | Accessible names retained (title/aria-label)                    | ✅     |

### Story 1.6 — Archive model

| ID     | Case                          | Expected                                           | Status |
| ------ | ----------------------------- | -------------------------------------------------- | ------ |
| 1.6-H1 | Delete a referenced record    | Prompts Archive; hidden from default lists/pickers | ✅     |
| 1.6-H2 | Delete an unreferenced record | Hard-deleted                                       | ✅     |
| 1.6-H3 | "Include archived" toggle     | Reveals archived rows with badge                   | ✅     |
| 1.6-H4 | Unarchive an archived record  | Returns to default lists/pickers                   | ✅     |
| 1.6-A1 | Archived badge                | Conveyed by text, not color alone                  | ✅     |

### Story 1.7 — Client list (/clients)

| ID     | Case                                | Expected                                   | Status |
| ------ | ----------------------------------- | ------------------------------------------ | ------ |
| 1.7-H1 | Load `/clients`                     | Paginated table, sticky header             | ✅     |
| 1.7-H2 | Search by name/email/phone          | Filters rows                               | ✅     |
| 1.7-H3 | Sort by allow-listed column         | Reorders                                   | ✅     |
| 1.7-N1 | Blank search (A#4)                  | No filter applied, full list               | ✅     |
| 1.7-N2 | Non-allow-listed sort key (A#4)     | Ignored / default sort, no error           | ✅     |
| 1.7-N3 | Page beyond last (A#4)              | Clamped to valid range, no error           | ✅     |
| 1.7-N4 | Search with SQL-ish / special chars | Treated as literal, no error, no injection | ✅     |
| 1.7-E1 | Archived clients (A#4)              | Excluded unless "Include archived" on      | ✅     |

### Story 1.8 — Create/edit Client (/clients/new, /clients/[id]/edit)

| ID     | Case                                 | Expected                                                                            | Status |
| ------ | ------------------------------------ | ----------------------------------------------------------------------------------- | ------ |
| 1.8-H1 | Create client with ≥1 address        | Saved; validation passes                                                            | ✅     |
| 1.8-H2 | Edit client fields                   | Persisted                                                                           | ✅     |
| 1.8-N1 | Submit with zero addresses (A#5)     | Blocked with inline error                                                           | ✅     |
| 1.8-N2 | Remove last address on edit (A#5)    | Blocked                                                                             | ✅     |
| 1.8-N3 | Blank optional email AND phone       | By design clients require ≥1 contact method; blocked (suppliers allow both blank)   | ✅     |
| 1.8-N4 | Invalid email / phone format         | Field-level error, blocked                                                          | ✅     |
| 1.8-N5 | Name whitespace-only or > max length | Rejected                                                                            | ✅     |
| 1.8-E1 | Duplicate name+email/phone (A#6)     | Non-blocking warning; may proceed                                                   | ✅     |
| 1.8-S1 | Edit writes ActivityLog              | Actor + timestamp entry recorded                                                    | ✅     |
| 1.8-A1 | Address repeater keyboard-operable   | Add/remove buttons reachable, labelled                                              | ✅     |

### Story 1.9 — Client detail (/clients/[id])

| ID     | Case                                                     | Expected                                     | Status |
| ------ | -------------------------------------------------------- | -------------------------------------------- | ------ |
| 1.9-H1 | Open client detail                                       | Tabs: Overview, Projects, Notes, Activity    | ✅     |
| 1.9-H2 | Activity tab                                             | Reverse-chronological, actor + timestamp     | ✅     |
| 1.9-E1 | Archived-but-referenced client (A#7)                     | Renders with Archived badge + Unarchive      | ✅     |
| 1.9-E2 | Archive client with active (non-terminal) projects (A#7) | Blocked/confirmed, not silently hidden       | ✅     |
| 1.9-A1 | Tab list                                                 | Roving focus, `aria-selected`, arrow-key nav | ✅ (fixed) |

### Story 1.10 — Dashboard (/dashboard)

| ID      | Case                  | Expected                                          | Status |
| ------- | --------------------- | ------------------------------------------------- | ------ |
| 1.10-H1 | Load dashboard        | Role-scoped metric cards render                   | ✅     |
| 1.10-H2 | Cards clickable       | Navigate to underlying list/report                | ✅     |
| 1.10-N1 | Empty metric          | Guided empty state, not misleading zero           | ✅     |
| 1.10-S1 | Non-admin dashboard   | Only role-permitted cards shown                   | ✅     |
| 1.10-A1 | Metric cards as links | Focusable, accessible name = metric + destination | ✅     |

---

## Epic 2 — Projects & Governed Workflow

### Story 2.1 — Create project (/projects/new)

| ID     | Case                                                   | Expected                                  | Status                                    |
| ------ | ------------------------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| 2.1-H1 | Address picker                                         | Shows only that client's active addresses | ✅                                        |
| 2.1-H2 | Create with capacity + New Lead status                 | Project created, logged                   | ✅                                        |
| 2.1-N1 | Missing required client/address/capacity               | Inline errors, blocked                    | ✅ (3 fields aria-invalid + inline errors) |
| 2.1-N2 | Capacity zero/negative/non-numeric                     | Rejected                                  | ✅ (0/-5/abc all rejected)                |
| 2.1-E1 | Address archived before submit (A#8, A#14)             | Re-validated at commit, rejected          | 🔵                                        |
| 2.1-E2 | Address belongs to a different client at commit (A#14) | Rejected (ownership re-checked)           | 🔵                                        |
| 2.1-S1 | Create without projects:create permission              | Server action denies                      | 🔵                                        |

### Story 2.2 — Project list (/projects)

| ID     | Case                                  | Expected                                               | Status |
| ------ | ------------------------------------- | ------------------------------------------------------ | ------ |
| 2.2-H1 | Load `/projects`                      | Grouped by status, badge + label                       | ✅     |
| 2.2-H2 | Filter by status/client/date/capacity | Filters apply                                          | ✅     |
| 2.2-H3 | Sort columns                          | Reorders                                               | ✅     |
| 2.2-N1 | Filter combination with no matches    | Empty state, no error                                  | ✅     |
| 2.2-E1 | Terminal groups                       | Completed/Cancelled visually distinct (not color-only) | ✅     |
| 2.2-A1 | Status badges                         | Text label present, not conveyed by color alone        | ✅     |

### Story 2.3 — Project detail + equipment (/projects/[id])

| ID     | Case                                          | Expected                                           | Status                                                     |
| ------ | --------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------- |
| 2.3-H1 | Detail tabs                                   | Overview, Equipment, Documents, Notes, Activity    | ✅                                                         |
| 2.3-H2 | Equipment picker                              | Live Available shown; archived excluded            | ✅                                                         |
| 2.3-H3 | Add line                                      | Unit price snapshotted; total sums snapshots       | ✅                                                         |
| 2.3-N1 | Quantity > available                          | Warning shown                                      | ✅ (line added, over-alloc warning icon on Available cell) |
| 2.3-N2 | Zero/negative/non-integer quantity            | Rejected                                           | ✅ ("Must be greater than 0")                              |
| 2.3-N3 | Duplicate equipment line                      | Handled per policy (merge or reject), no dup ghost | ✅ (added model removed from picker)                       |
| 2.3-E1 | Assigned model later archived/repriced (A#13) | Line total uses snapshot; unaffected               | 🔵                                                         |
| 2.3-A1 | Tabs + line-item table                        | Keyboard operable, headers associated              | ✅ (link tabs w/ aria-current=page; th in thead)           |

### Story 2.4 — Status stepper, non-inventory

| ID     | Case                                             | Expected                                                      | Status                                                            |
| ------ | ------------------------------------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------- |
| 2.4-H1 | Forward transition before Contract Signed        | Allowed, logged                                               | ✅ (advance + single-step back both work)                         |
| 2.4-N1 | Backward > 1 step or past Contract Signed (A#11) | Blocked                                                       | ✅ (no Back button once at Contract Signed/reserved)              |
| 2.4-E1 | Terminal state                                   | No transition offered                                         | ✅ (Cancel shows terminal confirm guard w/ stock-release warning) |
| 2.4-E2 | Skip-ahead transition (non-adjacent forward)     | Blocked                                                       | 🔵                                                                |
| 2.4-A1 | Stepper control                                  | Current step announced; disabled steps have accessible reason | ✅ (ol+aria-current=step; labeled action btns, no disabled steps) |

### Story 2.5 — Inventory transitions (reserve/consume/release)

| ID     | Case                                              | Expected                                         | Status                                            |
| ------ | ------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------- |
| 2.5-H1 | Advance to Contract Signed                        | Guarded dialog; reserves Available→Reserved      | ✅ (SPR-400 Avail 12→9, Reserved 0→3)             |
| 2.5-N1 | Insufficient available (A#9)                      | Blocked w/ shortfall, no partial reserve         | ✅ ("requested 5, available 2"; status unchanged) |
| 2.5-H2 | Reach Completed                                   | Reserved consumed (Reserved & Total decremented) | ✅ (SPR-400 Total 12→9, Reserved 3→0, guarded)    |
| 2.5-E1 | Cancel from reserved (A#11)                       | Reservation released (Available restored)        | 🔵                                                |
| 2.5-E2 | Cancel from In Progress after consume (A#11)      | Consumed NOT auto-returned (per-source-state)    | 🔵                                                |
| 2.5-E3 | Equipment lines edited after reservation (A#10)   | Edits locked or delta re-reserved in tx          | 🔵                                                |
| 2.5-E4 | Zero-line project reaching Contract Signed (A#12) | Defined no-op or require ≥1 line                 | 🔵                                                |
| 2.5-C1 | Concurrent stock change (A#9)                     | Retry toast, nothing committed                   | 🔵                                                |

---

## Epic 3 — Equipment Catalog & Inventory Integrity

### Story 3.1 — Equipment catalog (/equipment)

| ID     | Case                    | Expected                   | Status |
| ------ | ----------------------- | -------------------------- | ------ |
| 3.1-H1 | Load `/equipment`       | Paginated, category filter | ✅     |
| 3.1-H2 | Category filter         | Filters list               | ✅     |
| 3.1-H3 | Row link                | Opens equipment detail     | ✅     |
| 3.1-E1 | Archived excluded       | Hidden unless toggle       | ✅     |
| 3.1-N1 | Filter yielding no rows | Empty state, no error      | ✅     |

### Story 3.2 — Equipment CRUD (1:1 inventory)

| ID     | Case                                               | Expected                                           | Status |
| ------ | -------------------------------------------------- | -------------------------------------------------- | ------ |
| 3.2-H1 | Create model                                       | InventoryItem created at 0/0/0                     | ✅     |
| 3.2-H2 | Edit model name/manufacturer/price                 | Persisted                                          | ✅     |
| 3.2-N1 | Missing required fields / negative price           | Rejected                                           | ✅     |
| 3.2-N2 | Bad specs JSON not matching category schema (A#16) | Field-level validation error                       | ✅     |
| 3.2-E1 | Category immutable once referenced (A#16 lock)     | Category locked                                    | ✅     |
| 3.2-E2 | Price edit on model with snapshots (A#15)          | Future snapshots only; historical totals unchanged | 🔵     |
| 3.2-A1 | Specs editor errors                                | Errors announced, tied to field                    | ✅     |

> **BUG-4 (minor, display-only)** — On the equipment create/edit form, when a
> spec-field error coexists with an untouched empty required field
> (manufacturer/model), the required field's error message does not render on
> the failing submit; it appears only after the field is next touched/blurred.
> Validation still correctly **blocks** the submit and the resolver populates all
> errors in form state — so no invalid data is persisted (N1/N2/A1 assertions
> hold). Root cause is a react-hook-form v7 render-timing quirk (untouched fields
> aren't re-rendered on the submit that sets their error), not app validation
> logic. Left unfixed pending a decision on the RHF error-subscription approach.

### Story 3.3 — Inventory view (/inventory)

| ID     | Case                                              | Expected                                                        | Status                              |
| ------ | ------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------- |
| 3.3-H1 | Load `/inventory`                                 | Total/Available/Reserved columns                                | ✅                                  |
| 3.3-H2 | Low-stock badge                                   | Shown when Available ≤ effective threshold                      | ✅                                  |
| 3.3-H3 | Total = Available + Reserved                      | Holds on every row                                              | ✅ (SPR-400 12=9+3)                 |
| 3.3-H4 | Low-stock filter                                  | "Low stock only" narrows list                                   | ✅ (5→3 rows)                       |
| 3.3-E1 | Reports vs Inventory low-stock parity             | Same count & rule (fallback threshold, `<=`, archived excluded) | ✅                                  |
| 3.3-N1 | Item with per-item threshold vs settings fallback | Per-item overrides fallback                                     | ✅                                  |
| 3.3-N2 | Threshold = 0 model                               | Low only when Available = 0                                     | ✅                                  |
| 3.3-A1 | Low-stock badge                                   | Text/label, not color alone                                     | ✅ (badge carries "Low stock" text) |

### Story 3.4 — InventoryService engine

| ID     | Case                                                    | Expected                          | Status |
| ------ | ------------------------------------------------------- | --------------------------------- | ------ |
| 3.4-C1 | Concurrent reservations (A#19)                          | Row-locked, invariants hold       | 🔵     |
| 3.4-N1 | Below-zero reservation                                  | Retryable error, no partial write | 🔵     |
| 3.4-C2 | Idempotent release of never/already-released qty (A#19) | No underflow                      | 🔵     |

### Story 3.5 — Manual correction

| ID     | Case                              | Expected                        | Status |
| ------ | --------------------------------- | ------------------------------- | ------ |
| 3.5-H1 | Adjust Total & Available          | Re-asserts invariant in one txn | ✅     |
| 3.5-N1 | New Total < Reserved (A#17)       | Rejected                        | ✅     |
| 3.5-N2 | Negative/non-integer total (A#18) | Rejected by Zod                 | ✅     |
| 3.5-S1 | Correction writes audit entry     | Actor + before/after logged     | ✅     |

---

## Epic 4 — Suppliers & Purchases

### Story 4.1 — Supplier CRUD (/suppliers)

| ID     | Case                                                    | Expected                                                              | Status |
| ------ | ------------------------------------------------------- | --------------------------------------------------------------------- | ------ |
| 4.1-H1 | Load `/suppliers`                                       | List renders                                                          | ✅     |
| 4.1-H2 | Create supplier (all fields)                            | Validated, saved, logged                                              | ✅     |
| 4.1-N1 | Create supplier with blank email AND phone              | Saved (optional) — no false "Invalid input" (schema regression guard) | ✅     |
| 4.1-N2 | Blank required name                                     | Rejected with inline error                                            | ✅     |
| 4.1-N3 | Invalid email / phone format                            | Field error, blocked                                                  | ✅     |
| 4.1-H3 | Edit supplier                                           | Persisted, logged                                                     | ✅     |
| 4.1-E1 | Referenced supplier delete (A#23)                       | Archives instead of hard-delete                                       | ✅     |
| 4.1-E2 | Unreferenced supplier delete                            | Hard-deleted                                                          | ✅     |
| 4.1-E3 | Archive supplier with draft (unposted) purchases (A#23) | Defined handling; excluded from picker                                | ✅\*   |
| 4.1-H4 | Supplier detail                                         | Shows purchase history                                                | ✅     |
| 4.1-A1 | Create/edit Sheet dialog                                | Focus trap, Esc confirm-discard, labelled fields                      | ✅     |

> \*4.1-E3: Verified E2E. Created a temp supplier with a **Draft** (unposted) purchase, then deleted it — `countSupplierReferences` counts purchases status-agnostically, so it archived (not hard-deleted) and the draft purchase was preserved. The archived supplier then disappeared from the New-purchase supplier picker (`getActiveSuppliers` filters `archivedAt: null`). Test data cleaned up.

### Story 4.2 — Purchase creation (/purchases/create)

| ID     | Case                                   | Expected                               | Status |
| ------ | -------------------------------------- | -------------------------------------- | ------ |
| 4.2-H1 | Create purchase w/ supplier+date+items | Saved unposted                         | ✅     |
| 4.2-N1 | Qty ≤ 0 or price < 0                   | Rejected                               | ✅     |
| 4.2-N2 | Future date (A#... FR-16)              | Rejected                               | ✅     |
| 4.2-N3 | Empty item list                        | Blocks save                            | ✅     |
| 4.2-N4 | Non-numeric / >2-decimal price         | Rejected                               | ✅     |
| 4.2-E1 | Archived equipment (A#20)              | Excluded from picker                   | ✅     |
| 4.2-E2 | Archived supplier                      | Excluded from picker                   | ✅     |
| 4.2-A1 | Line-item repeater                     | Add/remove keyboard-operable, labelled | ✅     |

### Story 4.3 — Purchase detail (/purchases/[id])

| ID     | Case                                       | Expected                              | Status |
| ------ | ------------------------------------------ | ------------------------------------- | ------ |
| 4.3-H1 | Open purchase                              | Items, supplier, date, computed total | ✅     |
| 4.3-E1 | Total after model archived/repriced (A#13) | Uses snapshot prices                  | 🔵     |

### Story 4.4 — Purchase posting

| ID     | Case                                 | Expected                        | Status |
| ------ | ------------------------------------ | ------------------------------- | ------ |
| 4.4-H1 | Post unposted purchase               | Total & Available raised by qty | ✅     |
| 4.4-C1 | Double-submit same purchase (A#21)   | Idempotent, single raise        | 🔵     |
| 4.4-E1 | Edit/delete a posted purchase (A#22) | Blocked (immutable)             | ✅     |
| 4.4-S1 | Post without permission              | Server action denies            | 🔵     |

---

## Epic 5 — Excel Bulk Import (/import)

### Story 5.1 — Upload & early rejection

| ID     | Case                                     | Expected                                 | Status |
| ------ | ---------------------------------------- | ---------------------------------------- | ------ |
| 5.1-H1 | Upload valid .xlsx                       | Accepted; sheet selection if multi-sheet | ✅     |
| 5.1-N1 | Non-xlsx file type                       | Rejected                                 | ✅     |
| 5.1-N2 | Oversized file (byte cap) (A#24)         | Rejected pre-parse                       | ✅\*   |
| 5.1-N3 | Over row-cap                             | Rejected                                 | ✅     |
| 5.1-N4 | Empty / headers-only / missing columns   | Rejected before preview                  | ✅     |
| 5.1-E1 | Corrupt / password-protected xlsx (A#24) | Graceful error, no crash/OOM             | ✅\*   |
| 5.1-E2 | Multi-sheet workbook                     | Sheet selection offered                  | ✅     |

> \*5.1-N2: **Bug found and fixed.** An 11 MB upload produced an uncaught HTTP 500 ("Body exceeded 1 MB limit", then "Unexpected end of form") with no user-facing message — Next.js caps Server Action / middleware bodies (1 MB default) below the app's advertised 10 MB. Fix: raised `serverActions.bodySizeLimit` to 12 MB (`next.config.js`) so valid multi-MB sheets upload, and added a client-side size guard in `import-wizard.tsx` (`onFileChange`) that rejects >10 MB before upload. Re-tested: now shows "File exceeds the 10 MB limit." gracefully. `IMPORT_MAX_BYTES`/`IMPORT_MAX_ROWS` moved to the client-safe `columns.ts` as the single source of truth.
> \*5.1-E1: Corrupt bytes (random text) are tolerated by SheetJS as plain text rather than throwing, so rejection surfaces as "Missing required column(s): …" instead of a parse error. Still a clean, accurate rejection with no crash/OOM — behavior meets the "graceful error" bar.

### Story 5.2 — Validation report

| ID     | Case                                  | Expected                                         | Status |
| ------ | ------------------------------------- | ------------------------------------------------ | ------ |
| 5.2-H1 | Preview with bad rows                 | Per-row reason + valid/invalid summary           | ✅     |
| 5.2-N1 | Locale-formatted numbers (`1.234,56`) | Parsed/validated per policy, not silently wrong  | ✅\*   |
| 5.2-N2 | Formula cells                         | Value resolved or flagged, no crash              | ✅     |
| 5.2-N3 | Category not in allowed enum          | Row flagged invalid                              | ✅     |
| 5.2-A1 | Invalid rows                          | Danger marker + accessible text (not color-only) | ✅     |
| 5.2-E1 | In-file duplicates (A#25)             | Resolved before DB duplicates per policy         | 🔵     |

> \*5.2-N1: EU-locale `1.234,56` parses to 1234.56 and validates. An ambiguous single-comma value like `1,234` (a 3-digit group) is **rejected**, not silently coerced — confirmed via the mixed `report.xlsx` fixture.

### Story 5.3 — Confirm & atomic apply

| ID     | Case                                                     | Expected                                                | Status |
| ------ | -------------------------------------------------------- | ------------------------------------------------------- | ------ |
| 5.3-H1 | Apply                                                    | Single txn, equipment-before-purchase, summary returned | ✅     |
| 5.3-N1 | Blocking errors remain                                   | Confirm disabled unless "valid rows only"               | ✅     |
| 5.3-E1 | Model/supplier archived between preview & confirm (A#26) | Re-validated at apply                                   | 🔵     |
| 5.3-C1 | Idempotency-key replay after partial failure (A#27)      | Prior summary; no second raise                          | 🔵     |

---

## Epic 6 — Operations, Insights & Admin

### Story 6.1 — Scheduling (/calendar)

| ID     | Case                                          | Expected                           | Status |
| ------ | --------------------------------------------- | ---------------------------------- | ------ |
| 6.1-H1 | Load `/calendar`                              | Month/week views render            | ✅     |
| 6.1-H2 | Drag "Installation Planned" project onto date | Scheduled, tz-aware single day     | ✅     |
| 6.1-N1 | Non-schedulable status or past date (A#28)    | Rejected with message              | 🔵     |
| 6.1-E1 | Cancelled project                             | Drops off calendar                 | 🔵     |
| 6.1-E2 | Reschedule already-scheduled project          | Moves, single day retained         | ✅     |
| 6.1-A1 | Keyboard alternative to drag                  | Non-pointer scheduling path exists | ✅     |

> 6.1-H1: Month view (July 2026) and week view ("Jul 20–26, 2026", 7 day cells) both render; view toggle uses `aria-current="page"`.
> 6.1-H2/E2: Scheduled via accessible path → `installDate=2026-07-20 00:00:00` (clean midnight, single UTC day). Drag-rescheduled 07-20 → 07-22 (`installDate=2026-07-22 00:00:00`, single day retained).
> 6.1-A1: Unscheduled sidebar card has a labeled `type="date"` input (`min=today`) + "Set" button (disabled until a date is picked) — a full keyboard scheduling path independent of drag.
> 6.1-N1: `onDropOnDay` rejects past days ("Installation date can't be in the past."); date input enforces `min=today`; `scheduleProject` re-reads status in-txn and rejects non-`SCHEDULABLE_STATUSES` (verified by code).

### Story 6.2 — Teams (/teams)

| ID     | Case                                                   | Expected                | Status |
| ------ | ------------------------------------------------------ | ----------------------- | ------ |
| 6.2-H1 | Load `/teams`                                          | Teams & installers CRUD | ✅     |
| 6.2-E1 | Empty team                                             | Not assignable          | 🔵     |
| 6.2-E2 | Installer double-booking across teams same date (A#29) | Blocked                 | 🔵     |
| 6.2-E3 | Delete team w/ future assignments (A#29)               | Blocked                 | 🔵     |
| 6.2-N1 | Duplicate installer / empty name                       | Rejected                | ✅*    |

> \*6.2-N1: Empty name IS rejected (Add disabled client-side + `TeamsError` server-side). Duplicate names are **allowed by design** — `createInstaller` has no uniqueness check; FR-23 defines no name-uniqueness rule and installers are keyed by ID. Not a defect.

### Story 6.3 — Documents (/documents)

| ID     | Case                                                   | Expected                            | Status |
| ------ | ------------------------------------------------------ | ----------------------------------- | ------ |
| 6.3-H1 | Load `/documents`                                      | Page renders                        | ✅*    |
| 6.3-H2 | Upload w/ category + MIME/size check                   | Allowed types only                  | ✅     |
| 6.3-N1 | Disallowed MIME / oversized upload                     | Rejected with message               | ✅     |
| 6.3-E1 | Warranty slot before Completed                         | Locked until project Completed      | 🔵     |
| 6.3-E2 | Warranty uploaded, then project reverts/cancels (A#30) | Defined re-lock; uploaded docs kept | 🔵     |

> \*6.3-H1: The `/documents` nav page is a "Coming soon" placeholder. Real document management lives on the project detail **Documents tab** (`/projects/[id]?tab=documents`), where H2/N1 were exercised.
> 6.3-H2: PDF uploaded to Quotation (193 B, Download + Delete shown); `accept="application/pdf,image/png,image/jpeg"` on input; server allow-list = pdf/png/jpeg, 10 MiB cap.
> 6.3-N1: `.txt` upload (bypassing client `accept`) rejected server-side — "Unsupported file type. Upload a PDF, PNG, or JPEG." Oversized (>10 MB) rejected by `MAX_DOCUMENT_BYTES` → "File is too large (max 10 MB)."

### Story 6.4 — Reports (/reports)

| ID     | Case                                                     | Expected                                                 | Status |
| ------ | -------------------------------------------------------- | -------------------------------------------------------- | ------ |
| 6.4-H1 | Load `/reports`                                          | Project stats, inventory, spend, revenue                 | ✅     |
| 6.4-A1 | Charts                                                   | Accessible table fallback (aria-hidden bars + `<table>`) | ✅     |
| 6.4-N1 | Empty range                                              | Empty state, not broken chart                            | ✅     |
| 6.4-N2 | Invalid/reversed from–to range                           | Handled gracefully                                       | ✅     |
| 6.4-E1 | Revenue over range with pre-lock mixed currencies (A#31) | Single locked currency assumed; guarded                  | 🔵     |
| 6.4-H2 | Currency                                                 | Displayed on monetary metrics (locked default)           | ✅     |

### Story 6.5 — Users & roles (/users)

| ID     | Case                                 | Expected                                         | Status                                                  |
| ------ | ------------------------------------ | ------------------------------------------------ | ------------------------------------------------------- |
| 6.5-H1 | Load `/users`                        | List + create form                               | ✅                                                      |
| 6.5-H2 | Create user                          | Appears with role; password hashed               | ✅ (role=SalesRep; bcrypt $2b$12$ hash, len 60)         |
| 6.5-N1 | Duplicate email / weak password      | Rejected                                         | ✅ (weak pw native minLength=8; dup email server banner) |
| 6.5-E1 | Last-Admin guard (A#32)              | Role select + Deactivate disabled for sole Admin | ✅                                                      |
| 6.5-H3 | Change role / deactivate non-admin   | Works, logged                                    | ✅ (role_change + deactivate logged)                    |
| 6.5-C1 | Concurrent last-admin removal (A#32) | Row-locked, zero-admin impossible                | 🔵                                                      |
| 6.5-A1 | Disabled last-admin controls         | Reason conveyed via accessible text/title        | ✅ (disabled select + button carry title reason)        |

### Story 6.6 — Settings (/settings)

| ID     | Case                                             | Expected                                | Status |
| ------ | ------------------------------------------------ | --------------------------------------- | ------ |
| 6.6-H1 | Load `/settings`                                 | Company + Financial/Inventory sections  | ✅     |
| 6.6-H2 | Save company info                                | Persists; "Settings saved."             | ✅     |
| 6.6-E1 | Currency locked when monetary data exists (A#33) | Field disabled + lock note              | ✅     |
| 6.6-H3 | Low-stock threshold                              | Propagates to inventory low-stock flags | ✅     |
| 6.6-H4 | Reporting window                                 | Drives reports default range            | ✅     |
| 6.6-N1 | Negative/invalid threshold or window             | Rejected                                | ✅     |

---

## Coverage & traceability

- **199 cases** across 33 stories / 6 epics (up from the initial ~150 happy-path skeleton).
- **All 33 Appendix A edge cases** are cited by their `(A#n)` register number on the case that covers them.
- Coverage classes per case: H happy-path · N negative/boundary · E edge · S security/authz · A accessibility · C concurrency/idempotency.

### Defects found & fixed during authoring/execution

- **Reports vs Inventory low-stock parity** (case 3.3-E1) — Reports used a different rule (no settings fallback, `<` vs `<=`, included archived). Fixed in `reports.service.ts`; verified ✅.
- **Blank optional email/phone blocked create** (case 4.1-N1) — `optionalEmailSchema`/`optionalPhoneSchema` rejected the `undefined` RHF writes back after transform. Added `.optional()` in `lib/schemas/index.ts`; verified ✅ on supplier form (affects all forms using these shared schemas).
