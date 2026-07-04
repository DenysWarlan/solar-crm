---
epic: 4
story: 4.1
title: Supplier CRUD with purchase history
frs: [FR-15, FR-28]
---

# Story 4.1: Supplier CRUD with purchase history

As a Warehouse Manager,
I want to manage suppliers and see their purchase history,
So that I know who I buy from and what I bought (FR-15, FR-28).

**Acceptance Criteria:**

**Given** the supplier form
**When** I create/edit a supplier
**Then** Zod validates it and the change is logged (actor + timestamp)
**Given** a supplier referenced by purchases
**When** I delete it
**Then** the action becomes Archive; an unreferenced supplier may be hard-deleted
**Given** an archived supplier
**When** creating a purchase
**Then** it is excluded from the supplier picker (no purchases to archived suppliers)
**And** the supplier detail lists its purchase history.

**Edge cases covered:** referenced supplier archives instead of deleting; archived supplier excluded from the purchase picker (no purchases to archived); unreferenced supplier hard-deletable.
