---
title: Solar Installation CRM
status: final
created: 2026-07-01
updated: 2026-07-01
revision: edge-case-hardened
---

# PRD: Solar Installation CRM

_Working title — confirm._

## 0. Document Purpose

This PRD is the source of truth for the Solar Installation CRM — a web-based administration platform for companies that sell and install residential/commercial solar power systems. It is written for the PM, the implementing engineers, and the downstream BMAD workflows (architecture, UX, epics/stories). Vocabulary is anchored in the §3 Glossary; features are grouped with globally-numbered Functional Requirements (FR-N) nested under them; assumptions are tagged inline with `[ASSUMPTION]` and indexed in §12. The companion `architecture.md` and `ux-spec.md` build on this document — they do not restate it. Tech-stack rationale lives in `addendum.md`.

## 1. Vision

Solar installation companies run a fragmented back office: clients live in spreadsheets, project status lives in someone's head, equipment stock is reconciled by hand, and installation dates are juggled over the phone. As deal volume grows, the gaps between "offer sent," "contract signed," "equipment reserved," and "crew scheduled" become where margin and customer trust leak out.

The Solar Installation CRM unifies that workflow into one enterprise admin panel. It manages the full lifecycle — from a new lead, through quotation and contract, to equipment reservation, installation scheduling, and post-install warranty documentation — while keeping inventory, purchasing, and supplier data continuously in sync. A sales rep can convert a lead to a project and see in real time whether the panels and inverters for that system are in stock or need to be purchased. An operations manager can see every upcoming installation, which crew is assigned, and whether the warehouse can fulfill it.

It matters because solar installers are scaling operations faster than their tooling. This product replaces a stack of spreadsheets and disconnected tools with a single, role-aware system of record that makes the business legible: who the clients are, what's being built, what's in the warehouse, what's on order, and what's happening on the calendar this week.

## 2. Target User

### 2.1 Jobs To Be Done

- **As a Sales Rep**, I need to capture leads, move them through the sales pipeline, generate offers, and see equipment availability so I can close deals without over-promising on stock or timelines.
- **As an Operations / Project Manager**, I need to plan installations, assign crews, reserve equipment against projects, and track project status so nothing falls between "signed" and "installed."
- **As a Warehouse / Inventory Manager**, I need accurate available/reserved/total stock, and I need to record purchases from suppliers (manually or via bulk Excel import) so the numbers reps rely on are trustworthy.
- **As a Company Owner / Admin**, I need a dashboard of key business metrics and reports (revenue, project throughput, inventory value) plus control over users, roles, and settings so I can run and audit the business.
- **As an Installer / Technician** _(lightweight consumer of the system)_, I need to see my assigned installations and their addresses and equipment lists so I show up prepared.

### 2.2 Non-Users (v1)

- **End customers (homeowners).** No client-facing portal in v1 — clients never log in. Their data is managed _about_ them, not _by_ them.
- **Accountants / external finance systems.** No accounting-system integration or general ledger in v1; revenue figures are reporting aggregates, not bookkeeping.
- **Field mobile-first crews.** The app is responsive but is designed as a desktop admin panel; a dedicated installer mobile app is out of scope for v1.

### 2.3 Key User Journeys

- **UJ-1. Marta converts a warm lead into a scheduled installation.**
  - **Persona + context:** Marta, a sales rep at a 20-person solar installer, is following up on a homeowner who requested a quote for a 8 kWp rooftop system.
  - **Entry state:** Authenticated on desktop, on the Clients screen.
  - **Path:** She creates a Client with contact + installation address → creates a Project linked to that client, sets System Capacity 8 kWp and status `New Lead` → adds the panels/inverter/mounting the design calls for as assigned equipment → the system shows each item's available stock inline → she advances the project through `Contacted` → `Offer Sent`.
  - **Climax:** The customer accepts; Marta moves the project to `Contract Signed`, which reserves the assigned equipment against the project (available stock drops), and hands off to operations for scheduling.
  - **Resolution:** Project sits in `Installation Planned` with equipment reserved, ready for a calendar slot and crew.
  - **Edge case:** If an assigned item's available stock is insufficient at `Contract Signed`, the system flags a shortfall and surfaces it for purchasing rather than silently reserving a negative quantity.

- **UJ-2. Ops manager Kai schedules the week and assigns a crew.**
  - **Persona + context:** Kai runs operations; on Monday he plans the week's installations.
  - **Entry state:** Authenticated, on the Installation Calendar.
  - **Path:** He sees all projects in `Installation Planned` → drags one onto Thursday → assigns Installation Team "Crew A" → confirms the address and reserved equipment list.
  - **Climax:** The project moves to `In Progress` on the install date; the calendar shows Crew A booked Thursday.
  - **Resolution:** On completion Kai marks the project `Completed`; reserved equipment is consumed out of inventory and warranty documents are generated/attached.

- **UJ-3. Warehouse manager Dana bulk-imports a supplier delivery from Excel.**
  - **Persona + context:** Dana receives a supplier's delivery with 200 line items in a spreadsheet.
  - **Entry state:** Authenticated, on the Purchases → Excel Import screen.
  - **Path:** She uploads the `.xlsx` → the system parses and previews rows → validation flags malformed prices, unknown equipment models, and duplicate rows → she fixes/maps the flagged rows → confirms import.
  - **Climax:** A Purchase (with Purchase Items) is created and inventory total/available quantities increase atomically; the error report lists any skipped rows.
  - **Resolution:** Stock is up to date; reps immediately see the new availability. **Edge case:** if the file fails validation wholesale (wrong columns), nothing is imported and Dana gets a clear, row-referenced error report.

- **UJ-4. Owner Ola reviews the business on the dashboard.**
  - **Persona + context:** Ola owns the company and checks health daily. Authenticated, lands on the Dashboard.
  - **Path/Climax:** She sees total clients, active projects, inventory status, revenue, upcoming installations, and recent purchases at a glance, and drills into Reports for revenue and inventory breakdowns.
  - **Resolution:** She adjusts priorities for the week based on real numbers, not guesses.

## 3. Glossary

_Downstream workflows and readers must use these terms exactly. FRs, UJs, and SMs use Glossary terms verbatim._

- **User** — An authenticated person who operates the CRM, holding exactly one Role. Distinct from Client and Installer.
- **Role** — A named permission set assigned to a User (Admin, Sales Rep, Operations Manager, Warehouse Manager, Viewer). Governs which screens and actions are available.
- **Client** — A customer (person or organization) that buys/installs a solar system. Has contact info and one or more Installation Addresses. One Client has zero-to-many Projects.
- **Installation Address** — A physical site address belonging to a Client. A Client has one or more; each Project references exactly one of its Client's Installation Addresses.
- **Project** — A single solar installation engagement for one Client at one Installation Address, carrying a Status, System Capacity, assigned equipment, documents, and total cost. Belongs to exactly one Client.
- **Project Status** — The stage of a Project in the Project Workflow: `New Lead`, `Contacted`, `Offer Sent`, `Contract Signed`, `Installation Planned`, `In Progress`, `Completed`, `Cancelled`.
- **System Capacity** — The rated DC power of a Project's solar system, in kilowatt-peak (kWp).
- **Equipment** — A catalog model of a physical component: one of the Equipment Categories. Defined once with manufacturer, model, specifications, warranty, and price. Distinct from the stock of that model (Inventory Item).
- **Equipment Category** — The type of Equipment: Solar Panel, Inverter, Battery, Mounting System, Optimizer, Cable.
- **Inventory Item** — The warehouse stock record for one Equipment model, tracking Total Quantity, Available Quantity, and Reserved Quantity. One-to-one with an Equipment model.
- **Total Quantity** — All units of an Equipment model owned, = Available + Reserved.
- **Available Quantity** — Units of an Equipment model free to assign/reserve to a Project.
- **Reserved Quantity** — Units committed to Projects (at/after `Contract Signed`) but not yet consumed.
- **Assigned Equipment** — The link between a Project and the Equipment models (with quantities) it requires. Becomes Reserved Quantity when the Project reaches `Contract Signed`.
- **Supplier** — A vendor the company buys Equipment from. Has company + contact details and a Purchase history.
- **Purchase** — A purchase order recording Equipment bought from one Supplier on a purchase date, composed of Purchase Items.
- **Purchase Item** — A line on a Purchase: one Equipment model, a quantity, and a unit price.
- **Excel Import** — A bulk-load flow that ingests Equipment and/or Purchases from an `.xlsx` file with preview, validation, and confirmation.
- **Installation Team** — A named crew of Installers that can be assigned to a Project's installation.
- **Installer** — A technician who belongs to an Installation Team and performs installations. Distinct from User (an Installer is not necessarily a login account in v1).
- **Installation Calendar** — The scheduling surface mapping Projects to installation dates and Installation Teams.
- **Document** — A file attached to a Project, of type Quotation (Offer), Contract, Invoice, or Warranty.
- **Dashboard** — The landing screen aggregating key business metrics.
- **Report** — A generated analytical view (project statistics, inventory, purchases, revenue).

## 4. Features

_FRs are numbered globally so downstream artifacts have stable references even if features get reorganized._

### 4.1 Authentication & Authorization

**Description:** Users sign in with email + password (via Auth.js). Every User holds exactly one Role, and Roles gate access to screens and actions (RBAC). Unauthenticated requests are redirected to sign-in. Realizes the security foundation for all journeys.

**Functional Requirements:**

#### FR-1: Email/password authentication

A User can sign in and sign out; sessions persist across page reloads.
**Consequences (testable):**

- Unauthenticated access to any app route redirects to `/login`.
- Invalid credentials return an error without revealing whether the email exists.
- Sessions expire after an inactivity window `[ASSUMPTION: 8 hours]`.
- Every Server Action re-validates the session at entry; an expired/revoked session aborts the action before any write (no partial commit).
- Repeated failed logins are rate-limited/backed-off per account to blunt brute-force `[ASSUMPTION: lockout after 10 failures in 15 min]`.
- Password reset is Admin-initiated in v1 (Admin sets a new password / sends a reset); no self-service email reset. `[NOTE FOR PM: self-service reset is a v2 candidate.]`

#### FR-2: Role-based access control

An Admin can assign one Role to each User; the UI and API enforce the Role's permissions.
**Consequences (testable):**

- A Sales Rep cannot access Settings → Users, and API calls to those endpoints return 403.
- A Viewer can read all screens but every create/edit/delete control is hidden and server-rejected.
- Roles and their permission matrix are defined in §10.
- A Role change or deactivation takes effect on the User's next request (role is re-read per request, not cached for the session's life).

### 4.2 Dashboard

**Description:** The authenticated landing screen. Aggregates the business at a glance so an owner/manager (UJ-4) sees health without running reports. Metric cards plus recent-activity lists.

**Functional Requirements:**

#### FR-3: Business metric overview

A User can view total clients, active projects, inventory status, revenue, upcoming installations, and recent purchases. Realizes UJ-4.
**Consequences (testable):**

- "Active projects" counts Projects whose Status is not `Completed` or `Cancelled`.
- "Upcoming installations" lists Projects with an installation date ≥ today, soonest first.
- "Revenue" sums total cost of `Completed` Projects over a selectable period `[ASSUMPTION: current month + YTD toggle]`.
- Metrics respect the viewer's Role (a Sales Rep may see a scoped subset — see §10).

### 4.3 Clients

**Description:** CRM core. List, search, filter, and CRUD Clients; a Client Detail view shows contact info, installation address(es), related Projects, notes, and activity history. Realizes UJ-1 entry.

**Functional Requirements:**

#### FR-4: Client list with search & filter

A User can browse a paginated, sortable Client list and search/filter it.
**Consequences (testable):**

- Search matches name, email, and phone (case-insensitive, partial).
- Filters include has-active-project and created-date range.
- List uses server-side pagination for datasets > 50 rows.

#### FR-5: Create / edit / delete Client

A User with permission can create, edit, and delete Clients with validated input. Realizes UJ-1.
**Consequences (testable):**

- Required fields (name, at least one contact method, at least one Installation Address) are validated client- and server-side (Zod).
- A Client may hold multiple Installation Addresses; a new Project must pick one of them (FR-10).
- Deleting a Client is not a hard delete: a Client with Projects can only be **archived** (soft-delete). Archived Clients are hidden from default lists but retained for history (see FR-28 archive model).
- Duplicate detection: on create, a warning surfaces if an existing Client shares the same email or phone; the user may proceed or merge-later `[ASSUMPTION: warn, not block]`.

#### FR-6: Client detail with projects, notes & activity

A User can view a Client's full record: contact, installation address, related Projects, free-text Notes, and a chronological activity history.
**Consequences (testable):**

- Activity history records Project status changes and record edits with actor + timestamp.
- Related Projects link directly to their Project Detail.

### 4.4 Projects & Project Workflow

**Description:** The operational spine. Projects list (with Status, Client, System Capacity, installation date, total cost); Project Detail (client info, address, status, assigned equipment, documents, notes); and a governed Project Workflow with valid status transitions. Realizes UJ-1, UJ-2.

**Functional Requirements:**

#### FR-7: Project list

A User can browse/sort/filter Projects by Status, Client, installation date, and capacity.
**Consequences (testable):**

- Default view groups or filters by Project Status.
- Columns: Client, Status, System Capacity (kWp), installation date, total cost.

#### FR-8: Project detail

A User can view/edit a Project's client info, installation address, Status, Assigned Equipment, Documents, and Notes.
**Consequences (testable):**

- Assigned Equipment shows each model's Available Quantity inline. Realizes UJ-1.
- Total cost is derived from Assigned Equipment prices plus manual adjustments `[ASSUMPTION: labor/margin line items are manual]`.
- Each Assigned Equipment line **snapshots the Equipment unit price at the time of assignment**; a later change to the catalog price does not retroactively alter the Project's total cost or reported revenue.
- Removing an Assigned Equipment line from a Project that is already at/after `Contract Signed` **releases** that line's reserved stock (FR-14) in the same transaction.

#### FR-9: Governed status workflow

A User can advance a Project only through valid Project Workflow transitions.
**Consequences (testable):**

- Allowed forward path: `New Lead → Contacted → Offer Sent → Contract Signed → Installation Planned → In Progress → Completed`. `Cancelled` is reachable from any non-terminal state.
- **Backward transitions** are allowed only one step at a time along the forward path and only while the Project is _before_ `Contract Signed` (e.g. `Offer Sent → Contacted`). Once `Contract Signed` (stock reserved), the only exits are forward or `Cancelled`.
- **Terminal states:** `Completed` and `Cancelled` are terminal — no transition leaves them in v1. Correcting a mistaken `Completed`/`Cancelled` requires an explicit Admin stock correction (FR-13), which is logged. `[NOTE FOR PM: a guarded "reopen" is a v2 candidate.]`
- Reaching `Contract Signed` moves Assigned Equipment quantities from Available to Reserved (FR-14). If Available is insufficient, the transition is blocked with a shortfall message. Realizes UJ-1 edge case.
- A Project may reach `Contract Signed` with **zero** Assigned Equipment lines (reserves nothing); this is allowed and does not error.
- Reaching `Completed` consumes Reserved quantities out of Total (FR-14) and triggers Warranty Document availability (FR-24). Realizes UJ-2.
- **Concurrency:** two simultaneous transitions on the same Project are serialized (the Project row is locked for the transition); the losing request re-reads state and is rejected if no longer valid, so stock is never reserved twice.
- Every transition is written to the Client/Project activity history with actor + timestamp.

#### FR-10: Client → Project relationship

A User can create a Project only in the context of exactly one Client.
**Consequences (testable):**

- A Project cannot exist without a Client; the Client Detail lists all its Projects (FR-6).
- On creation the Project must reference one of its Client's Installation Addresses (FR-5).
- A Project **cannot be re-parented** to a different Client after creation (avoids orphaned activity/address history); a mistake is corrected by cancelling and recreating.

### 4.5 Equipment Catalog

**Description:** Manage the catalog of Equipment models across the six Equipment Categories, each with detailed specifications, warranty, price, and linked stock info.

**Functional Requirements:**

#### FR-11: Equipment catalog by category

A User can browse and filter Equipment by Equipment Category.
**Consequences (testable):**

- Categories: Solar Panel, Inverter, Battery, Mounting System, Optimizer, Cable.
- Each list row shows manufacturer, model, price, and current Available Quantity.

#### FR-12: Equipment model detail & CRUD

A User with permission can create/edit/delete an Equipment model with manufacturer, model, specifications, warranty, and price.
**Consequences (testable):**

- Specifications are stored as a category-keyed structured key/value set (JSON), e.g. panels have Wattage/efficiency; inverters have kW/phases. Resolves Open Q2.
- Creating an Equipment model creates its one-to-one Inventory Item at zero stock.
- An Equipment model referenced by any Assigned Equipment or Purchase Item, or with non-zero stock, **cannot be hard-deleted**; it is **archived** instead (FR-28) and hidden from pickers while retained for history.
- The Equipment Category **cannot be changed** once the model has Purchase Items or Assigned Equipment (its spec schema is category-bound).

### 4.6 Inventory

**Description:** Warehouse management. Tracks Total, Available, and Reserved quantities per Equipment model, kept consistent by project reservations (FR-9) and purchases (FR-16/FR-18).

**Functional Requirements:**

#### FR-13: Inventory view

A User can view stock levels (Total, Available, Reserved) per Equipment model, with low-stock indication.
**Consequences (testable):**

- Invariant surfaced: Total = Available + Reserved for every Inventory Item.
- Low-stock threshold is an optional per-item value: `null` = alerting disabled, `0` = alert when Available hits zero.
- **Manual stock correction** (Warehouse/Admin) adjusts **Total and Available together** (Reserved is never edited by hand); the operation re-asserts the invariant and refuses any edit that would drive Available or Reserved below zero. Every correction is logged (FR-6 activity).

#### FR-14: Reservation & consumption integrity

The system maintains inventory quantities as Projects reserve and consume Equipment.
**Consequences (testable):**

- On `Contract Signed`: Available −= qty, Reserved += qty (per assigned model). Guard: Available ≥ qty, else block.
- On `Completed`: Reserved −= qty, Total −= qty. Guard: Reserved ≥ qty, else the transition halts and flags a data-integrity error (never produces negative Reserved).
- On `Cancelled` after reservation: Reserved −= qty, Available += qty (reservation released).
- **Idempotency:** release/consume act on the Project's current reservation state; cancelling a Project that never reserved (pre-`Contract Signed`), or a double-submitted cancel, releases nothing — Available is never over-credited.
- Both `Available ≥ 0` **and** `Reserved ≥ 0` hold after every operation.
- Quantity mutations are transactional with a row lock on the Inventory Item; concurrent changes never drive Available or Reserved below zero. On lock contention the user sees a "stock changed, please retry" message rather than an opaque error.

### 4.7 Suppliers

**Description:** Manage Suppliers (company + contact details) and view each Supplier's Purchase history.

**Functional Requirements:**

#### FR-15: Supplier CRUD & purchase history

A User with permission can create/edit/delete Suppliers and view their Purchase history.
**Consequences (testable):**

- Supplier Detail lists all Purchases from that Supplier with dates and totals.
- A Supplier with Purchases cannot be hard-deleted; it is **archived** (FR-28) and retained for history.
- New Purchases cannot be recorded against an **archived** Supplier (it is hidden from the Purchase supplier picker).

### 4.8 Purchases

**Description:** Record Equipment bought from Suppliers. A Purchase groups Purchase Items (equipment, quantity, unit price) with supplier and purchase date. Purchases increase inventory. Supports manual creation and bulk Excel Import. Realizes UJ-3.

**Functional Requirements:**

#### FR-16: Manual purchase creation

A User can create a Purchase with a Supplier, purchase date, and one or more Purchase Items.
**Consequences (testable):**

- Each Purchase Item references an existing (non-archived) Equipment model, quantity > 0 (integer), unit price ≥ 0.
- Purchase total is the sum of (quantity × unit price) across items, stored as Decimal (no float).
- The purchase date may not be in the future `[ASSUMPTION]`.

#### FR-17: Purchase detail

A User can view a Purchase's items, quantities, unit prices, supplier, purchase date, and total.

#### FR-18: Purchase → inventory posting

Confirming a Purchase increases inventory for each Purchase Item's Equipment model.
**Consequences (testable):**

- Total += qty and Available += qty per item, transactionally.
- A Purchase cannot be double-posted (posting is idempotent — a `posted` flag guards re-application).
- A **posted** Purchase is immutable: quantities/prices cannot be edited in place. Correcting a posted Purchase is done by recording a compensating adjustment `[ASSUMPTION: v1 disallows edit/delete of posted purchases; corrections via manual stock adjustment FR-13]`, so inventory can never be silently driven negative.

### 4.9 Excel Import

**Description:** Bulk-load Equipment and/or Purchases from `.xlsx`, with a preview table, row-level validation, an error report, and an explicit import confirmation. Realizes UJ-3. Powered by `xlsx`.

**Functional Requirements:**

#### FR-19: File upload & preview

A User can upload an `.xlsx` file and see a parsed preview before importing. Realizes UJ-3.
**Consequences (testable):**

- Supported: `.xlsx` (and `.xls` `[ASSUMPTION]`); max size `[ASSUMPTION: 10 MB]`; max rows `[ASSUMPTION: 5,000 per import]`.
- The user selects (or the system defaults to the first) worksheet when the file has multiple sheets.
- An empty file, a headers-only file, or a file missing required columns is rejected up front with a clear message; nothing is parsed further.
- Preview shows the parsed rows mapped to target columns.

#### FR-20: Validation & error reporting

The system validates each row and produces a row-referenced error report.
**Consequences (testable):**

- Detects: missing/extra columns, malformed numbers (price/qty), unknown Equipment models, an Equipment Category outside the six allowed values, formula/merged cells, and duplicate rows.
- Numbers are normalized for locale (accepts `1.234,56` and `1,234.56`); ambiguous values are flagged, not guessed.
- **Duplicate scope is explicit:** duplicates are detected both _within the file_ and _against existing records_ for the import target; the user chooses skip-duplicates or treat-as-new per run.
- Each error names the row number and the offending field.
- Valid rows can be imported while invalid rows are skipped, or the user can cancel — the choice is explicit.

#### FR-21: Import confirmation & atomic apply

A User must confirm before any data is written; the apply is atomic per import.
**Consequences (testable):**

- No records are created until confirmation. Realizes UJ-3 edge case (wholesale failure imports nothing).
- When a single file contains both Equipment and Purchases, **Equipment is created before** the Purchase rows that reference it, so a purchase depending on a same-file new model does not fail as "unknown model."
- Successful import creates Equipment and/or Purchases and posts inventory (FR-18) in one transaction, then shows a summary (imported / skipped counts).
- The apply carries an **idempotency key** for the batch; a re-submitted or concurrently-confirmed identical import applies at most once (no double-posted stock).

### 4.10 Installation Calendar & Teams

**Description:** Schedule installations and manage crews. Assign Installation Teams (of Installers) to Projects on dates. Realizes UJ-2.

**Functional Requirements:**

#### FR-22: Installation scheduling

A User can schedule a Project's installation on a date and view all installations on a calendar. Realizes UJ-2.
**Consequences (testable):**

- Only Projects in `Installation Planned` (or later) appear as schedulable/scheduled.
- Calendar supports month and week views; scheduling sets the Project's installation date.
- Installation dates are stored timezone-aware and rendered in the configured company timezone (no off-by-one across DST/UTC).
- A single-day installation is assumed in v1 `[ASSUMPTION: multi-day/span installs deferred to v2]`.
- If a scheduled Project is `Cancelled`, its calendar entry is removed (or shown struck-through) rather than left as a ghost booking.

#### FR-23: Teams & installer assignment

A User can manage Installation Teams and their Installers, and assign a Team to a Project's installation.
**Consequences (testable):**

- A Team can be assigned to at most one Project per date `[ASSUMPTION: no double-booking]`; conflicts are flagged.
- Team/Installer roster is CRUD-managed.
- A Team with **zero Installers** cannot be assigned to an installation (flagged).
- A Team with **future assignments** cannot be deleted until those installations are reassigned or completed.

### 4.11 Documents

**Description:** Attach and manage Project Documents by type: Quotation (Offer), Contract, Invoice, Warranty.

**Functional Requirements:**

#### FR-24: Project document management

A User can upload/attach, categorize, view, and remove Documents on a Project.
**Consequences (testable):**

- Document types: Quotation, Contract, Invoice, Warranty.
- Uploads are restricted to an allow-list of types (PDF, PNG/JPG, common office docs) and a max size `[ASSUMPTION: 25 MB]`; other types are rejected.
- Warranty documents become available when a Project reaches `Completed` (FR-9). Since `Completed` is terminal (FR-9), warranty availability does not need to be re-locked in v1.
- `[ASSUMPTION: v1 stores uploaded files; automated PDF generation of offers/invoices is a v2 candidate — see §6.2]`.

### 4.12 Reports

**Description:** Business analytics: project statistics, inventory reports, purchase reports, revenue overview, with charts (Recharts).

**Functional Requirements:**

#### FR-25: Analytical reports

A User with permission can view project, inventory, purchase, and revenue reports over selectable periods.
**Consequences (testable):**

- Project statistics: counts by Status and completion trend.
- Inventory report: stock value (Σ Available × price) and low-stock list.
- Purchase report: spend by Supplier and period.
- Revenue overview: revenue by period from `Completed` Projects, with a chart. Revenue uses each Project's snapshotted cost (FR-8), so editing a catalog price later does not shift past revenue.
- A period with no data renders an explicit empty state (no blank/NaN charts); averages guard against divide-by-zero. Very large date ranges are bucketed/capped for performance.

### 4.13 Settings

**Description:** Application configuration: Users, Roles & Permissions, and general settings.

**Functional Requirements:**

#### FR-26: User & role administration

An Admin can create/edit/deactivate Users and assign Roles (see §10).
**Consequences (testable):**

- Only Admin can access this screen (FR-2).
- Deactivating a User revokes access at next request.
- The system **prevents deactivating or removing the Admin Role from the last active Admin** (blocks total lockout); a clear message explains why.
- **Bootstrap:** the initial Admin account is created by a seed/first-run step so a fresh deployment is reachable.

#### FR-27: General settings

An Admin can configure general settings (company info, low-stock thresholds, default currency, reporting period defaults).
**Consequences (testable):**

- The **default currency cannot be changed once monetary records exist** (Purchases, Projects with cost) in v1, since there is no FX conversion — this prevents silently reinterpreting historical amounts. `[NOTE FOR PM: per-record currency / conversion is a v2 concern.]`

### 4.14 Archiving (cross-cutting)

**Description:** A shared soft-delete model. Records that carry history — Clients, Suppliers, Equipment — are never hard-deleted once referenced; they are archived. This is a cross-cutting capability the above features depend on (FR-5, FR-12, FR-15).

**Functional Requirements:**

#### FR-28: Archive instead of destructive delete

A User with permission can archive a referenced Client, Supplier, or Equipment; archived records are hidden from default lists and selection pickers but retained and viewable.
**Consequences (testable):**

- Archiving is reversible (unarchive) by an authorized Role.
- Archived Suppliers/Equipment cannot be selected in new Purchases; archived Clients cannot receive new Projects.
- Hard delete is permitted only for records with **no** references (e.g. a Client with no Projects, Equipment with zero stock and no purchase/assignment history).
- Every archive/unarchive is written to activity history (FR-6).

## 5. Non-Goals (Explicit)

- **Not a customer-facing portal.** Clients and Installers do not log in in v1.
- **Not an accounting system.** No general ledger, tax handling, or accounting-software integration; revenue is reporting-only.
- **Not a design/engineering tool.** No PV system design, shading analysis, or CAD; System Capacity and equipment lists are entered, not computed.
- **Not a procurement marketplace.** No live supplier catalogs, RFQs, or e-procurement; purchases are recorded, not transacted.
- **Not a native mobile app.** Responsive web only in v1.
- **Not multi-tenant SaaS in v1** `[ASSUMPTION: single-company deployment; multi-org tenancy is a later concern]`.

## 6. MVP Scope

### 6.1 In Scope (phased delivery)

The MVP is delivered in six phases, each independently shippable:

- **Phase 1 — Foundation:** Authentication (FR-1/2) incl. seed Admin, Application Layout & navigation, Dashboard (FR-3), Clients (FR-4/5/6), and the shared Archive model (FR-28) since Clients need it immediately.
- **Phase 2 — Projects:** Projects list & detail (FR-7/8), Project Workflow (FR-9), Client→Project relationship (FR-10).
- **Phase 3 — Equipment & Inventory:** Equipment Catalog (FR-11/12), Inventory management + reservation integrity (FR-13/14).
- **Phase 4 — Suppliers & Purchases:** Suppliers (FR-15), Purchases + manual creation + inventory posting (FR-16/17/18).
- **Phase 5 — Excel Import:** Upload/preview (FR-19), validation/errors (FR-20), confirmation/atomic apply (FR-21).
- **Phase 6 — Scheduling, Docs & Reports:** Installation Calendar & Teams (FR-22/23), Documents (FR-24), Reports (FR-25). Settings (FR-26/27) delivered alongside as RBAC/config matures.

### 6.2 Out of Scope for MVP

- Automated PDF generation of quotations/contracts/invoices — v2. `[NOTE FOR PM: offer-generation is emotionally load-bearing for sales; revisit if Phase 6 has room.]`
- Client-facing portal / installer mobile app — v2+.
- Accounting/ERP and payment-gateway integrations — v2+.
- Multi-tenant / multi-company support — later.
- Automated supplier reordering / low-stock purchase suggestions — v2.
- Email/SMS notifications to clients — v2.
- Advanced audit log UI (beyond per-record activity history) — v2.

## 7. Success Metrics

**Primary**

- **SM-1**: Pipeline legibility — % of active Projects with an accurate Status maintained in-app. Target ≥ 95% within 60 days of rollout. Validates FR-7, FR-9.
- **SM-2**: Inventory accuracy — variance between system Available Quantity and physical count at audit. Target ≤ 2%. Validates FR-13, FR-14, FR-18, FR-21.
- **SM-3**: Adoption — the operating team runs the business in the CRM instead of spreadsheets (weekly active users = full ops team). Validates all.

**Secondary**

- **SM-4**: Import efficiency — median time to import a supplier delivery of ~200 lines < 5 minutes including corrections. Validates FR-19/20/21.
- **SM-5**: Scheduling reliability — % of installations scheduled with a crew and no double-booking. Target ≥ 98%. Validates FR-22/23.

**Counter-metrics (do not optimize)**

- **SM-C1**: Data-entry burden — do not chase pipeline legibility (SM-1) by making status changes so heavy that reps avoid the tool. Watch median clicks/time per status change. Counterbalances SM-1.
- **SM-C2**: Import permissiveness — do not raise import success rate (SM-4) by weakening validation (FR-20); silent bad data destroys SM-2. Counterbalances SM-4.

## 8. Cross-Cutting NFRs

- **Performance:** List screens respond < 300 ms server time at 10k clients / 50k projects with server-side pagination; dashboard aggregates < 1 s.
- **Data integrity:** All inventory quantity mutations (reserve, consume, release, purchase-post, import) are transactional; the invariant Total = Available + Reserved holds after every operation.
- **Security:** RBAC enforced at API layer (not just UI); passwords hashed (Auth.js); all mutations require an authenticated session; input validated with Zod at the boundary.
- **Auditability:** Project status transitions and record create/edit/delete carry actor + timestamp (activity history).
- **Accessibility:** Target WCAG 2.1 AA for the admin panel (keyboard nav, labels, contrast) via shadcn/ui primitives.
- **Reliability:** Excel import is all-or-nothing per confirmed batch; a failed import leaves no partial writes.
- **Observability:** Server errors logged with correlation to user/action `[ASSUMPTION]`.

## 9. Constraints & Guardrails

- **Tech stack (fixed by stakeholder):** Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, React Hook Form + Zod, TanStack Table, Prisma, PostgreSQL, Auth.js, `xlsx`, Recharts. Rationale in `addendum.md`; the architecture must honor this stack.
- **Single deployment** per company (no tenancy layer in v1).
- **Currency:** single default currency configured in Settings (FR-27); no FX in v1.

## 10. Roles & Permissions

Five Roles gate screens/actions (FR-2). Matrix (C=create, R=read, U=update, D=delete):

| Screen / Capability            | Admin | Sales Rep          | Operations Mgr | Warehouse Mgr | Viewer |
| ------------------------------ | ----- | ------------------ | -------------- | ------------- | ------ |
| Dashboard                      | R     | R (scoped)         | R              | R             | R      |
| Clients                        | CRUD  | CRUD               | R              | R             | R      |
| Projects & Workflow            | CRUD  | CRU (own/assigned) | CRUD           | R             | R      |
| Equipment Catalog              | CRUD  | R                  | R              | CRUD          | R      |
| Inventory                      | CRUD  | R                  | R              | CRUD          | R      |
| Suppliers                      | CRUD  | R                  | R              | CRUD          | R      |
| Purchases + Excel Import       | CRUD  | R                  | R              | CRUD          | R      |
| Calendar & Teams               | CRUD  | R                  | CRUD           | R             | R      |
| Documents                      | CRUD  | CRU (own projects) | CRUD           | R             | R      |
| Reports                        | R     | R (scoped)         | R              | R             | R      |
| Settings (Users/Roles/General) | CRUD  | —                  | —              | —             | —      |

`[ASSUMPTION: "scoped" = a Sales Rep sees metrics/reports for their own clients/projects; sharpen during architecture.]`

## 11. Open Questions

_Resolved during the edge-case review (2026-07-01):_

- ~~Equipment specifications~~ → **Resolved**: structured JSON key/values keyed by category (FR-12).
- ~~Client delete/archive policy~~ → **Resolved**: soft-delete/Archive model (FR-28); hard delete only for unreferenced records.
- ~~Reservation timing~~ → **Resolved**: reserve at `Contract Signed` (FR-9, FR-14).

_Still open:_

1. Total-cost model: exact shape of manual labor/margin line items on a Project (unit price is snapshotted per FR-8; the line-item structure is still to detail). (Affects FR-8, FR-25.)
2. Are Installers ever login Users, or purely roster entities in v1? (Affects User vs Installer in Glossary, §10.)
3. Document storage target — DB blob, local disk, or object storage (S3-compatible)? (Affects FR-24, architecture — behind a storage interface.)
4. Sales-rep "scoped" dashboard/report semantics (§10) — confirm exact scoping rule.
5. Posted-purchase correction UX — v1 uses manual stock adjustment (FR-18); confirm whether a dedicated "purchase reversal" is needed sooner.

## 12. Assumptions Index

- §4.1 FR-1 — Session inactivity window 8 hours; login lockout after 10 failures / 15 min; password reset is Admin-initiated in v1.
- §4.2 FR-3 — Revenue period = current month + YTD toggle.
- §4.3 FR-5 — Duplicate client (same email/phone) warns, does not block.
- §4.4 FR-8 — Labor/margin entered as manual line items; unit prices snapshotted at assignment.
- §4.5 FR-12 — Equipment specs stored as structured key/values per category; category immutable once referenced.
- §4.6 FR-13 — Low-stock threshold optional per-item (`null`=off, `0`=alert-at-empty); manual correction adjusts Total+Available.
- §4.6 FR-14 — Both Available ≥ 0 and Reserved ≥ 0 enforced; release is idempotent.
- §4.4 FR-9 — Equipment reserved at `Contract Signed`; `Completed`/`Cancelled` terminal; limited one-step backward before signing.
- §4.8 FR-16/18 — Purchase date not in future; posted purchases immutable (correct via stock adjustment).
- §4.9 FR-19/20/21 — Accept `.xls` + `.xlsx`; 10 MB / 5,000-row max; locale number parsing; equipment created before dependent purchase rows; batch idempotency key.
- §4.10 FR-22 — Single-day installs; tz-aware dates; cancelled projects drop off the calendar.
- §4.10 FR-23 — No team double-booking; empty teams not assignable.
- §4.11 FR-24 — v1 stores uploaded files (type allow-list, 25 MB max); automated PDF generation deferred to v2.
- §4.13 FR-27 — Default currency locked once monetary records exist (no FX in v1).
- §4.14 FR-28 — Archive (soft-delete) for referenced Clients/Suppliers/Equipment; reversible.
- §5 — Single-company (non-multi-tenant) deployment in v1.
- §10 — "Scoped" sales-rep visibility limited to own clients/projects.
