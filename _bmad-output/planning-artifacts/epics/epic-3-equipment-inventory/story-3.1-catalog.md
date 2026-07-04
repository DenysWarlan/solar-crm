---
epic: 3
story: 3.1
title: Equipment catalog with category filter
frs: [FR-11, UX-DR3]
---

# Story 3.1: Equipment catalog with category filter

As a Warehouse Manager,
I want to browse and filter equipment by the six categories,
So that I can find models quickly (FR-11, UX-DR3).

**Acceptance Criteria:**

**Given** equipment models across the six categories
**When** I open the catalog
**Then** it lists models server-paginated and filterable by category, excluding archived models unless "Include archived" is on
**When** a category has no models
**Then** a guided empty state is shown
**And** each row links to the equipment detail.

**Edge cases covered:** archived models excluded unless include-archived on; empty-category guided state.
