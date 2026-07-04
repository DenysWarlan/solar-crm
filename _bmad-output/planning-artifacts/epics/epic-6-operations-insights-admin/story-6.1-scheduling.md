---
epic: 6
story: 6.1
title: Installation scheduling on a tz-aware calendar
frs: [FR-22, UX-DR12]
---

# Story 6.1: Installation scheduling on a tz-aware calendar

As an Operations Manager,
I want to schedule schedulable projects on a month/week calendar,
So that installs land on the right dates (FR-22, UX-DR12).

**Acceptance Criteria:**

**Given** projects in a schedulable state (Installation Planned)
**When** I open the calendar and drag a project onto a date
**Then** it is scheduled on a single, timezone-aware day and appears on both month and week views
**When** I attempt to schedule a non-schedulable or a past date
**Then** the action is rejected with a message
**Given** a project is Cancelled
**When** the calendar renders
**Then** it drops off the calendar.

**Edge cases covered:** non-schedulable status or past date rejected; Cancelled projects drop off the calendar; installs constrained to a single tz-aware day.
