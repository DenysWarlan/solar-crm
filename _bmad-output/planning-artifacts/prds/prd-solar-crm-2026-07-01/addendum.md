# PRD Addendum — Solar Installation CRM

Depth that belongs downstream (architecture/UX) but not in the PRD body.

## Tech-stack rationale (stakeholder-fixed)

| Concern            | Choice                                    | Why                                                                                                         |
| ------------------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| App framework      | Next.js (App Router) + React + TypeScript | One framework for SSR admin panel + API (route handlers / server actions); strong typing end-to-end.        |
| Styling / UI       | Tailwind CSS + shadcn/ui                  | Fast, consistent, accessible primitives without a heavy component-library lock-in. Owns the design system.  |
| Forms / validation | React Hook Form + Zod                     | Zod schemas shared between client forms and server validation → single source of truth for FR consequences. |
| Tables             | TanStack Table                            | Sorting/filtering/pagination for Clients, Projects, Equipment, Inventory, Purchases lists.                  |
| ORM / DB           | Prisma + PostgreSQL                       | Relational integrity for the entity graph; transactions for inventory invariants (FR-14, FR-18, FR-21).     |
| Auth               | Auth.js                                   | Session + credentials; role claims for RBAC (FR-2).                                                         |
| Excel              | `xlsx` (SheetJS)                          | Parse `.xlsx` for the import pipeline (FR-19/20/21).                                                        |
| Charts             | Recharts                                  | Dashboard + Reports visualizations (FR-3, FR-25).                                                           |

The stack is deliberately mainstream to build a production-like enterprise admin panel without unnecessary complexity.

## Options considered / rejected (v1)

- **Multi-tenant from day one** — rejected; single-company deployment keeps the data model and RBAC simple. Tenancy is a later concern (§5).
- **Server-side PDF generation for offers/invoices** — deferred to v2 (§6.2); v1 stores uploaded documents.
- **Object storage for documents** — open question (§11.6); local/DB acceptable for a single-company MVP, S3-compatible preferred if volume grows.
- **Separate cost/quote engine** — rejected for v1; total cost is derived from assigned equipment + manual line items (§11.1).

## Inventory invariant mechanics (for architecture)

State machine touching inventory (per Assigned Equipment model qty `q`):

- `Contract Signed`: `Available -= q; Reserved += q` (guard: `Available >= q`, else block with shortfall).
- `Completed`: `Reserved -= q; Total -= q`.
- `Cancelled` (post-reservation): `Reserved -= q; Available += q`.
- Purchase post (FR-18): `Total += q; Available += q`.
- Excel import (FR-21): batched purchase posts in one transaction.

All wrapped in DB transactions with row locks on the affected Inventory Items to prevent oversell under concurrency (NFR §8 data integrity).
