---
epic: 2
story: 2.3
title: Project detail, equipment picker, and total cost
frs: [FR-8, UX-DR6, AD-8]
---

# Story 2.3: Project detail, equipment picker, and total cost

As a Sales Rep,
I want a project detail where I assign equipment at a snapshotted price and see the running total,
So that I can build an accurate quote (FR-8, UX-DR6, AD-8).

**Acceptance Criteria:**

**Given** a project not yet at Contract Signed
**When** I open the Equipment tab and add a model
**Then** the picker shows live Available Quantity inline, excludes archived equipment, snapshots the unit price onto the line at add-time, and warns if the chosen quantity exceeds Available
**And** the project total cost sums line snapshot prices and is unaffected if a model is later archived or its catalog price later changes
**Given** a line quantity of zero or negative
**When** entered
**Then** it is rejected by validation
**And** detail tabs are Overview, Equipment, Documents, Notes, Activity (UX-DR4).

**Edge cases covered:** total stays correct when a model is later archived or its catalog price changes (snapshot); zero/negative line quantity rejected; archived equipment excluded from the picker; over-available quantity warned.
