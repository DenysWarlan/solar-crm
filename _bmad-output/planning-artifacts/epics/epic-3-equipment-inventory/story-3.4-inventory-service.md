---
epic: 3
story: 3.4
title: InventoryService — reservation, consumption, release engine
frs: [FR-14, AD-3, NFR-2, NFR-6]
---

# Story 3.4: InventoryService — reservation, consumption, release engine

As the platform,
I want a single row-locked InventoryService that owns all stock mutations,
So that reservations and consumption can never violate the invariants (FR-14, AD-3, NFR-2, NFR-6).

**Acceptance Criteria:**

**Given** concurrent reservation requests on the same item
**When** they execute
**Then** each runs in a row-locked transaction, and the invariants Total=Available+Reserved, Available>=0, and Reserved>=0 hold after every operation
**Given** a reservation that would drive Available below zero
**When** attempted
**Then** it is rejected with a retryable contention/shortfall error and no partial write
**Given** a release for an already-released or never-reserved quantity
**When** called
**Then** it is idempotent (keyed by reservation id) and does not drive Reserved below zero
**Given** a consumption
**When** applied
**Then** Reserved and Total decrement together atomically
**And** every mutation is logged for audit correlation (NFR-7).

**Edge cases covered:** concurrent reservations serialized by row lock; below-zero reservation rejected with retryable error (no partial write); release idempotent by reservation id, never underflows Reserved; consume decrements Reserved + Total atomically.
