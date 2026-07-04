---
epic: 1
story: 1.10
title: Role-scoped dashboard overview
frs: [FR-3, UX-DR9, NFR-1]
---

# Story 1.10: Role-scoped dashboard overview

As a CRM user,
I want a dashboard of the metrics my role cares about,
So that I see the state of the business at a glance (FR-3, UX-DR9, NFR-1).

**Acceptance Criteria:**

**Given** my role
**When** the dashboard loads
**Then** it shows role-scoped metric cards — total clients, active projects, inventory status, revenue, upcoming installations, recent purchases — each a label + large tabular number, aggregated within the NFR-1 <1s budget
**And** all date/time aggregates are timezone-correct
**Given** a metric with no data yet
**When** rendered
**Then** the card shows a guided empty state rather than a zero that looks like an error
**And** each card is clickable through to its underlying list/report (UX-DR9)
**And** revenue uses snapshot-based figures in the locked default currency.

**Edge cases covered:** empty metric shows guided state, not a misleading zero; all aggregates timezone-correct; revenue uses snapshot figures in the locked currency.
