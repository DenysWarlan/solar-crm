---
epic: 3
story: 3.2
title: Equipment model CRUD with 1:1 inventory item
frs: [FR-12, AD-6, AD-8]
---

# Story 3.2: Equipment model CRUD with 1:1 inventory item

As a Warehouse Manager,
I want to create and edit equipment models with category-specific specs,
So that the catalog is accurate and stock tracking begins at zero (FR-12, AD-6, AD-8).

**Acceptance Criteria:**

**Given** the equipment create form
**When** I save a model (manufacturer, model, category, specs, warranty, price)
**Then** a per-category Zod schema validates the specs JSON, and a 1:1 InventoryItem is created at Total=Available=Reserved=0 in the same transaction
**Given** a model already referenced by a project line or purchase
**When** I edit it
**Then** its category is immutable, and price/spec edits apply to future snapshots only (existing project/purchase totals are unchanged)
**Given** a referenced model
**When** I delete it
**Then** the action becomes Archive; an unreferenced model may be hard-deleted (FR-28)
**Given** specs that violate the category schema
**When** saved
**Then** the write is rejected with field-level errors.

**Edge cases covered:** category immutable once referenced; price/spec edits affect future snapshots only (historical totals unchanged); specs JSON validated against per-category schema; referenced model archives instead of deleting.
