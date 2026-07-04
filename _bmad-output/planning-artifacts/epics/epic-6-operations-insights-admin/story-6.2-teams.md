---
epic: 6
story: 6.2
title: Teams and installer assignment without double-booking
frs: [FR-23, UX-DR12]
---

# Story 6.2: Teams and installer assignment without double-booking

As an Operations Manager,
I want to manage teams/installers and assign a crew without conflicts,
So that no crew is double-booked (FR-23, UX-DR12).

**Acceptance Criteria:**

**Given** teams and installers
**When** I CRUD them
**Then** an empty team is not assignable, and changes are validated and logged
**Given** an installer already booked that date (in any team)
**When** I try to assign them again
**Then** the double-booking is flagged and blocked
**Given** a team with future assignments
**When** I try to delete it
**Then** deletion is blocked until those assignments are reassigned/cleared.

**Edge cases covered:** empty team not assignable; installer double-booking across any team on the same date blocked; deleting a team with future assignments blocked.
