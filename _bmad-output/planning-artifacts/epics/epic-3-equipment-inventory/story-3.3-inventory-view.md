---
epic: 3
story: 3.3
title: Inventory view with low-stock indicator
frs: [FR-13, UX-DR8]
---

# Story 3.3: Inventory view with low-stock indicator

As a Warehouse Manager,
I want to see Total/Available/Reserved per model with a low-stock flag,
So that I know what I can commit and what to reorder (FR-13, UX-DR8).

**Acceptance Criteria:**

**Given** inventory items
**When** the view loads
**Then** each row shows Total, Available, Reserved (right-aligned numerics) and a low-stock badge when Available is below the configured threshold
**And** the invariant Total=Available+Reserved holds for every displayed row
**When** no equipment exists yet
**Then** an empty state prompts "Add equipment to start tracking stock."

**Edge cases covered:** invariant Total=Available+Reserved holds for every displayed row; low-stock badge below configured threshold; empty inventory guided state.
