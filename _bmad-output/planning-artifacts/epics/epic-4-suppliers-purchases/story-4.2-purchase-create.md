---
epic: 4
story: 4.2
title: Manual purchase creation with snapshot-priced items
frs: [FR-16, AD-8]
---

# Story 4.2: Manual purchase creation with snapshot-priced items

As a Warehouse Manager,
I want to record a purchase with a supplier, a date, and one or more items,
So that deliveries are captured accurately (FR-16, AD-8).

**Acceptance Criteria:**

**Given** the purchase form
**When** I add items
**Then** each requires an active (non-archived) equipment model, quantity > 0, and unit price >= 0, with the unit price snapshotted onto the item
**When** the purchase date is in the future
**Then** it is rejected
**When** the item list is empty
**Then** save is blocked (1..n items required)
**And** the purchase is created in an unposted state.

**Edge cases covered:** archived equipment excluded from item picker; qty > 0 and unit price >= 0 enforced; future purchase date rejected; empty item list blocks save.
