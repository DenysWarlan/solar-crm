---
epic: 1
story: 1.3
title: Session revalidation, deactivation cutoff, and Admin password reset
frs: [FR-1, AD-11]
---

# Story 1.3: Session revalidation, deactivation cutoff, and Admin password reset

As an Admin,
I want sessions revalidated per action and the ability to reset a user's password,
So that revoked access takes effect immediately and locked-out users can recover (FR-1, AD-11).

**Acceptance Criteria:**

**Given** a signed-in user whose account is deactivated or whose role changed
**When** they issue their next request
**Then** the per-request session/RBAC re-check reflects the new state and blocks a deactivated account (AD-11)
**Given** an Admin initiates a password reset for a user
**When** the reset is issued
**Then** a single-use, time-boxed token is produced, all of that user's existing sessions are invalidated, and reuse or an expired token is rejected
**Given** a reset requested for an unknown email
**When** submitted
**Then** the response is indistinguishable from the known-email case.

**Edge cases covered:** deactivated/role-changed account cut off on next request; reset token single-use + time-boxed + reuse/expiry rejected; all existing sessions invalidated on reset; unknown-email reset returns known-email parity.
