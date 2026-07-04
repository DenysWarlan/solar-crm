---
epic: 5
story: 5.3
title: Confirmation and atomic ordered apply
frs: [FR-21, AD-7, NFR-6]
---

# Story 5.3: Confirmation and atomic ordered apply

As a Warehouse Manager,
I want one confirmed apply that is all-or-nothing and cannot double-post,
So that a bulk delivery lands reliably (FR-21, AD-7, NFR-6).

**Acceptance Criteria:**

**Given** a validated preview
**When** blocking errors remain
**Then** Confirm is disabled unless I explicitly choose "import valid rows only"; a wholly-invalid file imports nothing
**When** I confirm
**Then** the apply runs in a single transaction with equipment-created-before-purchase ordering and a batch idempotency key, raising inventory via the same posting path as Epic 4, and returns a summary (e.g., "194 imported, 6 skipped")
**Given** a referenced model or supplier was archived between preview and confirm
**When** apply runs
**Then** referenced entities are re-validated at apply time and the batch fails atomically if invalid (no partial writes)
**Given** the same idempotency key is replayed after a partial UI failure
**When** received
**Then** the prior summary is returned and no second inventory raise occurs.

**Edge cases covered:** Confirm disabled until errors resolved or "valid rows only" chosen; wholly-invalid file imports nothing; referenced model/supplier re-validated at apply (batch fails atomically if invalid); idempotency-key replay returns prior summary (no double raise); equipment-before-purchase ordering.
