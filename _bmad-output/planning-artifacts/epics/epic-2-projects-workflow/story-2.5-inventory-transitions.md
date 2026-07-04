---
epic: 2
story: 2.5
title: Inventory-affecting transitions — reserve, consume, release
frs: [FR-9, AD-3, AD-4]
---

# Story 2.5: Inventory-affecting transitions — reserve, consume, release

As a Sales Rep,
I want signing, completing, and cancelling a project to move stock correctly and atomically,
So that inventory always reflects committed work (FR-9, AD-3, AD-4).

**Acceptance Criteria:**

**Given** a project with equipment lines advancing to Contract Signed
**When** I confirm the guarded dialog stating the stock effect
**Then** InventoryService reserves the quantities in a row-locked transaction, moving Available→Reserved, with status change + activity log in the same transaction
**Given** Available is insufficient for any line at Contract Signed
**When** I attempt the transition
**Then** it is blocked with a shortfall message linking to Purchases; no partial reservation is committed (Available>=0 invariant preserved)
**Given** a project reaching Completed
**When** confirmed
**Then** reserved stock is consumed (Reserved decremented, Total decremented)
**Given** a project Cancelled from a reserved (pre-Completed) state
**When** confirmed
**Then** the reservation is released idempotently (Available restored); a Cancel from Completed does not auto-return already-consumed stock and is disallowed as a stepper move
**Given** a concurrent request changed stock first
**When** my transition is rejected
**Then** a "Stock changed — refresh and try again" toast appears and nothing is committed
**Given** equipment lines are edited after reservation
**When** saved
**Then** edits are blocked once Reserved (or re-reserve the delta in the same transaction), keeping Reserved consistent with the project's lines.

**Edge cases covered:** insufficient Available at Contract Signed blocks with shortfall (no partial reserve); concurrent stock change → retry toast, nothing committed; consume vs release depends on source state; Cancel from Completed does not auto-return consumed stock; zero-equipment project at Contract Signed handled; post-reservation line edits blocked or delta re-reserved.
