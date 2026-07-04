---
epic: 4
story: 4.4
title: Purchase → inventory posting (transactional, idempotent, immutable)
frs: [FR-18, AD-3, NFR-2, NFR-6]
---

# Story 4.4: Purchase → inventory posting (transactional, idempotent, immutable)

As a Warehouse Manager,
I want posting a purchase to raise inventory once and lock the record,
So that stock rises accurately without double-counting (FR-18, AD-3, NFR-2, NFR-6).

**Acceptance Criteria:**

**Given** an unposted purchase
**When** I confirm posting
**Then** InventoryService raises Total and Available by each item's quantity in one row-locked transaction and marks the purchase posted
**Given** a double-submit or retry of the same posting
**When** it arrives
**Then** an idempotency key + row lock on the posted flag prevents a second inventory raise
**Given** a posted purchase
**When** I attempt to edit or delete it
**Then** the mutation is blocked (immutable once posted)
**And** the invariant Total=Available+Reserved holds after posting.

**Edge cases covered:** concurrent double-submit/retry prevented by idempotency key + row lock on posted flag; posted purchase immutable (edit/delete blocked); invariant holds after posting.
