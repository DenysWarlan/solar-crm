---
epic: 1
story: 1.6
title: Cross-cutting Archive model
frs: [FR-28, AD-10, UX-DR10]
---

# Story 1.6: Cross-cutting Archive model

As a data steward,
I want records archived instead of destructively deleted, reversibly,
So that referenced history is preserved while retired records leave everyday views (FR-28, AD-10, UX-DR10).

**Acceptance Criteria:**

**Given** an `archivedAt` field on Client, Supplier, and Equipment and `onDelete: Restrict` on references
**When** a user deletes a record that is referenced
**Then** the action becomes "Archive" (with confirmation), the record is hidden from default lists and pickers, and shows an "Archived" badge in history views
**Given** an unreferenced record
**When** the user deletes it
**Then** a hard delete is permitted
**Given** an archived record's detail
**When** the user chooses Unarchive
**Then** the record returns to default lists and pickers
**Given** a list with the "Include archived" toggle on
**When** applied
**Then** archived rows appear with their badge.

**Edge cases covered:** delete → Archive when referenced vs hard-delete when unreferenced; unarchive restores to pickers/lists; include-archived toggle reveals badged rows; `onDelete: Restrict` blocks orphaning.
