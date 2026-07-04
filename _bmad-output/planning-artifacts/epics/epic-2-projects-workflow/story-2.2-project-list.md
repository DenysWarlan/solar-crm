---
epic: 2
story: 2.2
title: Project list grouped by status
frs: [FR-7, UX-DR3]
---

# Story 2.2: Project list grouped by status

As a Sales Rep,
I want the project list grouped by status and sortable/filterable,
So that I can see pipeline stage distribution at a glance (FR-7, UX-DR3).

**Acceptance Criteria:**

**Given** projects across the 8 statuses
**When** the list loads
**Then** rows are grouped by Status and sortable/filterable by Status, Client, install date, and capacity, server-paginated per NFR-1
**And** Completed and Cancelled groups are visually distinct (terminal), with status shown by badge + label (not color alone)
**When** no projects exist
**Then** an empty state guides the user to create one from a client.

**Edge cases covered:** terminal (Completed/Cancelled) groups visually distinct; status shown by badge + label, not color alone; empty list guides to create from a client.
