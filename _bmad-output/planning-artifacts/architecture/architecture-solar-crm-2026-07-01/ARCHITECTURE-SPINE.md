---
name: 'Solar Installation CRM'
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: 'modular monolith — Next.js App Router with domain service layer'
scope: 'Full Solar Installation CRM system, delivered as a new Nx-managed Next.js app'
status: final
created: '2026-07-01'
updated: '2026-07-01'
binds: [FR-1..FR-28]
sources: ['_bmad-output/planning-artifacts/prds/prd-solar-crm-2026-07-01/prd.md']
companions: []
---

# Architecture Spine — Solar Installation CRM

## Design Paradigm

**Modular monolith on Next.js App Router.** One deployable Next.js application inside the existing Nx workspace (added via `@nx/next`). The domain is split into modules; each module owns its routes, UI, and a service layer that is the _only_ path to the database.

Layer → location mapping:

```text
apps/solar-crm/
  src/app/                 # App Router — route groups per domain (UI + server actions)
  src/modules/<domain>/    # application services (business rules) — the only DB callers
  src/lib/                 # cross-cutting: auth, rbac, db (Prisma client), zod schemas, excel
  src/components/          # shadcn/ui + shared presentational components
  prisma/                  # schema.prisma, migrations, seed
```

There is **no separate API service in v1**. The App Router (Server Actions for mutations, route handlers for uploads/exports) _is_ the application boundary. The pre-existing `apps/api` (Express) and `apps/shop` (React Router/Vite) are unrelated scaffold and are not part of this system.

## Invariants & Rules

Dependency direction (a builder cannot read this off compliant code — enforce it):

```mermaid
graph TD
  UI["App Router UI (server + client components)"] --> SA["Server Actions / Route Handlers"]
  SA --> SVC["Domain Services (src/modules/*)"]
  SVC --> REPO["Prisma Client (src/lib/db)"]
  REPO --> DB[("PostgreSQL")]
  SA --> RBAC["requireRole() guard"]
  SA --> ZOD["Zod schemas (src/lib/schemas)"]
  UI -.forbidden.-> REPO
```

### AD-1 — Modular-monolith App Router paradigm [ADOPTED]

- **Binds:** all
- **Prevents:** ad-hoc placement of business logic; a parallel API service diverging from the app.
- **Rule:** Each domain (clients, projects, equipment, inventory, suppliers, purchases, calendar/teams, documents, reports, settings) is a route group under `src/app/(<domain>)` plus a service in `src/modules/<domain>`. Mutations use Server Actions; file upload/download use route handlers.

### AD-2 — Layered dependency direction

- **Binds:** all
- **Prevents:** UI and DB coupling; untestable logic embedded in components.
- **Rule:** UI → Server Action → domain service → Prisma. **UI/components never import the Prisma client.** All data access goes through a `src/modules/<domain>` service function.

### AD-3 — Inventory is the sole owner of stock quantities

- **Binds:** FR-13, FR-14, FR-18, FR-21 (Inventory, reservations, purchases, import)
- **Prevents:** two writers driving `Available`/`Reserved` negative; drift between reservation, purchase, and import paths (the classic "incompatible owners" hole).
- **Rule:** Only `InventoryService` mutates `Total`/`Available`/`Reserved`. Every mutation runs inside a single Prisma `$transaction` with a row lock (`SELECT … FOR UPDATE`) on the affected `InventoryItem`, and asserts **all three** invariants post-write — `Total = Available + Reserved`, `Available ≥ 0`, **`Reserved ≥ 0`** — else the transaction rolls back. Consume (`Completed`) guards `Reserved ≥ qty` before decrement; release is **idempotent** (keyed on the Project's reservation state, so a double-cancel or pre-reservation cancel is a no-op). Manual stock correction adjusts `Total` and `Available` together (never `Reserved`). Lock-contention rollbacks surface to the caller as a retryable "stock changed" error, never a raw 500.

### AD-4 — Project status changes flow through one workflow service

- **Binds:** FR-8, FR-9, FR-14
- **Prevents:** invalid transitions; inventory side-effects firing from scattered call sites; concurrent double-reservation.
- **Rule:** No code sets `Project.status` directly. `ProjectWorkflowService.transition(projectId, to)` locks the Project row, validates the allowed transition graph (forward path; one-step backward only _before_ `Contract Signed`; `Completed` and `Cancelled` are **terminal**), and, in the _same_ transaction, invokes `InventoryService` (reserve on `Contract Signed`, consume on `Completed`, release on `Cancelled`) and writes the ActivityLog (AD-9). Concurrent transitions on one Project are serialized by the row lock; the loser re-reads and is rejected if its precondition no longer holds. A Project with zero Assigned Equipment transitions normally (reserves nothing).

### AD-5 — RBAC is enforced server-side, always

- **Binds:** FR-2, FR-26, and every mutation
- **Prevents:** privilege escalation via direct action/endpoint calls when UI controls are hidden.
- **Rule:** Every Server Action and route handler begins with `requireRole(session, capability)` resolved against the single permission matrix in `src/lib/rbac`. UI hiding of controls is cosmetic only. The matrix (PRD §10) is the one source of truth; no inline role checks elsewhere.

### AD-6 — One Zod schema per entity, shared client+server

- **Binds:** all input boundaries (FR-5, FR-12, FR-16, FR-20, FR-27…)
- **Prevents:** client/server validation divergence; unvalidated writes.
- **Rule:** Each entity has one Zod schema in `src/lib/schemas` used by React Hook Form on the client and re-validated in the Server Action before any write. The server never trusts client-validated data.

### AD-7 — Excel import is parse-then-apply, atomic

- **Binds:** FR-19, FR-20, FR-21
- **Prevents:** partial imports; silent bad data; double-posted stock.
- **Rule:** Phase 1 parses + validates with no writes and returns a preview + row-referenced error report (locale-normalized numbers; rejects formula/merged cells and out-of-enum categories; dedupe scoped both in-file and against existing records). Phase 2 (explicit confirm) applies the batch in a single `$transaction`, **creating Equipment before dependent Purchase rows**, then posting to inventory via `InventoryService` (AD-3). The batch carries an **idempotency key**; a re-submitted or concurrent identical confirm applies at most once. Any error aborts the whole batch.

### AD-8 — Money and quantity representation

- **Binds:** FR-8, FR-16, FR-18, FR-25 (any monetary/quantity field)
- **Prevents:** float rounding errors in prices/revenue; negative or fractional stock.
- **Rule:** Money is stored as Prisma `Decimal` (never JS float); a single currency (Settings), **locked once monetary records exist** (no FX in v1). Unit prices are **snapshotted** onto `AssignedEquipment` and `PurchaseItem` at creation so later catalog-price edits don't rewrite project cost or revenue. Quantities are non-negative integers. All timestamps stored UTC and rendered in the configured/user locale.

### AD-9 — Auditable activity history

- **Binds:** FR-6, FR-9, NFR auditability
- **Prevents:** untraceable state changes.
- **Rule:** Project status transitions and create/update/delete on core entities append an `ActivityLog` row (actor userId, action, entity type+id, timestamp) written **in the same transaction** as the change.

### AD-10 — Archive-over-delete for referenced entities

- **Binds:** FR-5, FR-12, FR-15, FR-28
- **Prevents:** dangling foreign keys and lost history from hard-deleting referenced records; independent modules choosing incompatible delete semantics.
- **Rule:** `Client`, `Supplier`, and `Equipment` carry an `archivedAt` nullable timestamp. A hard delete is permitted only when no references exist (checked in-service); otherwise the record is archived. Archived records are excluded from default list queries and selection pickers via a shared query helper, and are non-selectable for new Projects/Purchases. Prisma relations use `onDelete: Restrict` to enforce this at the DB even if a caller bypasses the service.

### AD-11 — Session and RBAC re-checked per request

- **Binds:** FR-1, FR-2, FR-26
- **Prevents:** revoked/expired sessions completing writes; role changes ignored until relogin; last-Admin lockout.
- **Rule:** Every Server Action / route handler re-validates the session and re-reads the User's current Role at entry (no session-lifetime role caching); a failed check aborts before any write. `Settings` user administration refuses any operation that would leave zero active Admins.

## Consistency Conventions

| Concern                 | Convention                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Naming — entities       | Prisma models singular PascalCase (`Client`, `Project`, `InventoryItem`, `PurchaseItem`); tables mapped to `snake_case`.        |
| Naming — files/dirs     | Route groups `src/app/(clients)/…`; services `src/modules/<domain>/<domain>.service.ts`; schemas `src/lib/schemas/<entity>.ts`. |
| Naming — server actions | Verb-first, colocated `actions.ts` per route group; each returns a typed `ActionResult<T>` discriminated union.                 |
| IDs                     | `cuid()`/`uuid` string PKs via Prisma default.                                                                                  |
| Dates                   | Stored UTC (`DateTime`); formatted at the edge only.                                                                            |
| Money                   | Prisma `Decimal`, single currency from Settings; formatted at the edge.                                                         |
| Errors                  | Server Actions return `{ ok: false, error }`; never throw across the UI boundary. Validation errors carry field paths from Zod. |
| Auth                    | Auth.js session; `requireRole()` guard first line of every mutation (AD-5).                                                     |
| Logging                 | Server errors logged with `{ userId, action, entity }` correlation.                                                             |
| Tables                  | TanStack Table with server-side pagination for lists > 50 rows (FR-4).                                                          |
| Tasks                   | Run via Nx: `nx serve solar-crm`, `nx build solar-crm`, `nx test solar-crm`.                                                    |

## Stack

| Name                                | Version                   |
| ----------------------------------- | ------------------------- |
| Nx (workspace)                      | 23.0.1 (existing)         |
| Next.js (App Router) via `@nx/next` | 15.x                      |
| React / React DOM                   | 19.0.0 (workspace-pinned) |
| TypeScript                          | 5.x                       |
| Tailwind CSS                        | 4.x                       |
| shadcn/ui                           | latest                    |
| React Hook Form                     | 7.x                       |
| Zod                                 | 3.x                       |
| TanStack Table                      | 8.x                       |
| Prisma ORM                          | 6.x                       |
| PostgreSQL                          | 16                        |
| Auth.js (next-auth)                 | 5.x                       |
| xlsx (SheetJS)                      | 0.20.x                    |
| Recharts                            | 2.x                       |

_Versions verified as current-generation at authoring (Jan 2025 knowledge); the code owns exact pins once `package.json` exists._

## Structural Seed

Core-entity ERD (names + relationships; attributes that are invariants live in ADs, not here):

```mermaid
erDiagram
  User }o--|| Role : has
  Client ||--o{ InstallationAddress : "has"
  Client ||--o{ Project : owns
  Project }o--|| InstallationAddress : "at"
  Project ||--o{ AssignedEquipment : requires
  Equipment ||--o{ AssignedEquipment : "assigned via (price snapshot)"
  Equipment ||--|| InventoryItem : "stock of"
  Equipment }o--|| EquipmentCategory : "categorized as"
  Supplier ||--o{ Purchase : supplies
  Purchase ||--o{ PurchaseItem : contains
  Equipment ||--o{ PurchaseItem : "bought as (price snapshot)"
  Project ||--o{ Document : has
  Project }o--o| InstallationTeam : "scheduled with"
  InstallationTeam ||--o{ Installer : includes
  Project ||--o{ ActivityLog : records
  Client ||--o{ ActivityLog : records
```

Notes: `Client`, `Supplier`, `Equipment` carry `archivedAt` (AD-10). `AssignedEquipment` and `PurchaseItem` store a snapshot `unitPrice` (AD-8). A `Project` references exactly one of its `Client`'s `InstallationAddress` rows.

Source tree (scaffold, not a mirror):

```text
apps/solar-crm/
  prisma/
    schema.prisma          # models above; InventoryItem invariants per AD-3
    seed.ts
  src/
    app/
      (auth)/login/
      (dashboard)/
      (clients)/           # list, [id] detail, actions.ts
      (projects)/          # list, [id] detail, workflow actions
      (equipment)/
      (inventory)/
      (suppliers)/
      (purchases)/         # manual + import route handler
      (calendar)/          # calendar + teams
      (documents)/
      (reports)/
      (settings)/          # users, roles, general
      api/                 # route handlers: file upload/download, excel
    modules/
      clients/ projects/ equipment/ inventory/ suppliers/
      purchases/ scheduling/ documents/ reports/ settings/
    lib/
      db.ts                # Prisma client singleton
      auth.ts              # Auth.js config
      rbac.ts              # permission matrix + requireRole()
      schemas/             # one Zod schema per entity (AD-6)
      excel/               # parse + validate pipeline (AD-7)
    components/            # shadcn/ui + shared
```

## Capability → Architecture Map

| Capability / Area                 | Lives in                                                                            | Governed by       |
| --------------------------------- | ----------------------------------------------------------------------------------- | ----------------- |
| Auth & RBAC (FR-1, FR-2, FR-26)   | `lib/auth`, `lib/rbac`, `(auth)`, `(settings)`                                      | AD-5, AD-6, AD-11 |
| Dashboard (FR-3)                  | `(dashboard)`, `modules/reports`                                                    | AD-2, AD-5        |
| Clients (FR-4–6)                  | `(clients)`, `modules/clients`                                                      | AD-2, AD-6, AD-9  |
| Projects & Workflow (FR-7–10)     | `(projects)`, `modules/projects`                                                    | AD-4, AD-3, AD-9  |
| Equipment Catalog (FR-11–12)      | `(equipment)`, `modules/equipment`                                                  | AD-2, AD-6        |
| Inventory (FR-13–14)              | `(inventory)`, `modules/inventory`                                                  | AD-3              |
| Suppliers (FR-15)                 | `(suppliers)`, `modules/suppliers`                                                  | AD-2, AD-9        |
| Purchases (FR-16–18)              | `(purchases)`, `modules/purchases`                                                  | AD-3, AD-8        |
| Excel Import (FR-19–21)           | `lib/excel`, `(purchases)`, route handler                                           | AD-7, AD-3        |
| Calendar & Teams (FR-22–23)       | `(calendar)`, `modules/scheduling`                                                  | AD-2, AD-4        |
| Documents (FR-24)                 | `(documents)`, `modules/documents`, route handler                                   | AD-2, AD-5        |
| Reports (FR-25)                   | `(reports)`, `modules/reports`                                                      | AD-2, AD-8        |
| Settings (FR-26–27)               | `(settings)`, `modules/settings`                                                    | AD-5, AD-11       |
| Archiving — cross-cutting (FR-28) | shared query helper in `lib/db` + per-domain services (clients/equipment/suppliers) | AD-10             |

## Deferred

- **Document storage backend** — DB blob vs local disk vs S3-compatible object storage (PRD Open Q6). v1 may use local disk behind a route handler; interface behind `modules/documents` so the backend can swap without touching callers.
- **Deployment & environments / hosting provider** — not owned at MVP authoring; Next.js standalone output + managed Postgres is the assumed shape. Decide provider (Vercel vs container on a cloud VM) before Phase 1 ships.
- **Background jobs / notifications** — none in v1 (email/SMS deferred per PRD §6.2); revisit when notifications land.
- **Multi-tenancy** — single-company (PRD §5); a `tenantId` discriminator is the future seam, not built now.
- **Posted-purchase reversal** — v1 corrects via manual stock adjustment (AD-3); a dedicated purchase-reversal flow is a v2 candidate (PRD Open Q5).

_Resolved since v1 authoring (were deferred/open):_ equipment spec schema → JSON keyed by category (AD-8/FR-12); reservation timing → `Contract Signed` (AD-4); delete semantics → archive-over-delete (AD-10).
