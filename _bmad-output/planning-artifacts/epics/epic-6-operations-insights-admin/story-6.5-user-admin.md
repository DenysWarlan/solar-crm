---
epic: 6
story: 6.5
title: User and role administration with last-Admin guard
frs: [FR-26, AD-11]
---

# Story 6.5: User and role administration with last-Admin guard

As an Admin,
I want to manage users and roles safely,
So that access is controlled without ever locking out all Admins (FR-26, AD-11).

**Acceptance Criteria:**

**Given** users and roles
**When** I create, deactivate, or change a user's role
**Then** the change is validated, logged, and effective on that user's next request
**Given** an attempt to deactivate or role-remove the last active Admin
**When** submitted
**Then** it is blocked with an inline "You can't remove the last Admin account," and the control is disabled with a tooltip until a second Admin exists
**Given** concurrent removals that could each leave zero Admins
**When** they execute
**Then** the active-Admin count is checked under a row lock in the transaction, preventing a zero-Admin race
**And** a seed bootstrap Admin exists on first run.

**Edge cases covered:** last active Admin cannot be deactivated/role-removed (inline block + disabled control); concurrent removals checked under row lock to prevent zero-Admin race; role change effective next request; seed Admin on first run.
