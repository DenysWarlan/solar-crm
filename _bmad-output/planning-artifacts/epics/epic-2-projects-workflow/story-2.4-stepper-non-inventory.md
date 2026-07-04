---
epic: 2
story: 2.4
title: Status stepper — non-inventory transitions
frs: [FR-9, UX-DR5]
---

# Story 2.4: Status stepper — non-inventory transitions

As a Sales Rep,
I want to advance a project through the pre-contract statuses with a guarded stepper,
So that the pipeline reflects reality without illegal jumps (FR-9, UX-DR5).

**Acceptance Criteria:**

**Given** a project before Contract Signed
**When** I use the stepper
**Then** only valid forward transitions and a single backward step are allowed, each writing an ActivityLog entry (actor + timestamp) in one transaction (AD-4, AD-9)
**Given** a project at or past Contract Signed
**When** I attempt a backward move
**Then** it is blocked
**Given** a terminal state (Completed/Cancelled)
**When** rendered
**Then** the stepper exposes no transition (correcting terminal states is an Admin stock-adjustment path, not a stepper move).

**Edge cases covered:** backward move allowed only one step and only before Contract Signed; terminal states expose no stepper transition; every transition logged in one transaction.
