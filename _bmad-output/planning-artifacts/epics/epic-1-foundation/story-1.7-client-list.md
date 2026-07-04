---
epic: 1
story: 1.7
title: Client list with server-side pagination, sort, search, filters
frs: [FR-4, NFR-1, UX-DR3]
---

# Story 1.7: Client list with server-side pagination, sort, search, filters

As a Sales Rep,
I want a fast, searchable, filterable client list,
So that I can find any client at scale (FR-4, NFR-1, UX-DR3).

**Acceptance Criteria:**

**Given** up to 10k clients
**When** the list loads
**Then** it returns server-paginated within the NFR-1 budget, sortable by allow-listed columns only, with a TanStack Table (sticky header, 44px rows, right-aligned numerics)
**And** search matches name/email/phone; a blank search is treated as no-filter
**When** a page beyond the last is requested
**Then** the page number is clamped to the valid range rather than erroring
**When** an un-allow-listed sort key is supplied
**Then** it is rejected/ignored (no raw column injection)
**And** archived clients are excluded unless "Include archived" is on
**And** the list has loading skeletons and a guided empty state (UX-DR8).

**Edge cases covered:** blank search treated as no-filter; page beyond last clamped (no error); non-allow-listed sort key rejected (no column injection); archived clients excluded by default.
