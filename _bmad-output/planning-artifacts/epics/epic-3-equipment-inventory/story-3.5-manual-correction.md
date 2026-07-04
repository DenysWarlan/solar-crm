---
epic: 3
story: 3.5
title: Manual inventory correction
frs: [FR-13, NFR-2]
---

# Story 3.5: Manual inventory correction

As a Warehouse Manager,
I want to manually correct a model's stock,
So that the ledger matches a physical count (FR-13, NFR-2).

**Acceptance Criteria:**

**Given** an inventory item
**When** I submit a manual correction
**Then** it adjusts Total and Available together and re-asserts Total=Available+Reserved in one transaction
**When** the correction would make the new Total less than the current Reserved
**Then** it is rejected (Available>=0 preserved)
**When** a negative or non-integer value is entered
**Then** Zod rejects it (int >= 0)
**And** the correction is written to the audit log with actor + timestamp.

**Edge cases covered:** correction rejected when new Total < current Reserved (Available>=0 preserved); negative/non-integer rejected by Zod (int >= 0); invariant re-asserted in one transaction.
