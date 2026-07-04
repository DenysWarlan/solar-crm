---
epic: 6
story: 6.3
title: Project document management with warranty unlock
frs: [FR-24]
---

# Story 6.3: Project document management with warranty unlock

As an Operations Manager,
I want to upload typed documents to a project, with warranty gated by completion,
So that paperwork is organized and warranties are only issued when valid (FR-24).

**Acceptance Criteria:**

**Given** a project
**When** I upload a document
**Then** it is categorized (Quotation/Contract/Invoice/Warranty) against a MIME allow-list and size cap, stored behind the swappable storage interface
**Given** the project is not yet Completed
**When** I open the Warranty slot
**Then** it is locked until the project reaches Completed
**Given** a project reverts from Completed or is Cancelled after a warranty upload
**When** the state changes
**Then** already-uploaded documents are retained and the warranty slot's locked/unlocked behavior is explicitly defined (no orphaned/ambiguous state).

**Edge cases covered:** warranty slot locked until Completed; revert-from-Completed / Cancel retains uploaded docs with defined re-lock behavior; MIME allow-list + size cap enforced.
