---
epic: 1
story: 1.8
title: Create/edit Client with 1..n installation addresses
frs: [FR-5, UX-DR11, AD-6]
---

# Story 1.8: Create/edit Client with 1..n installation addresses

As a Sales Rep,
I want to create and edit a client with one or more installation addresses,
So that projects can later target a specific site (FR-5, UX-DR11, AD-6).

**Acceptance Criteria:**

**Given** the client create/edit Sheet with an Installation Addresses section
**When** I save
**Then** Zod validates the payload client- and server-side, requiring at least one address on both create and edit (addresses.min(1))
**When** I attempt to remove the last remaining address
**Then** the form blocks it with an inline error
**Given** a potential duplicate (match on name + email/phone)
**When** I save
**Then** a non-blocking duplicate warning is shown and I may proceed
**And** edit writes an ActivityLog entry (actor + timestamp) in the same transaction (AD-9)
**And** the Sheet supports dirty-check confirm on cancel/Esc (UX-DR8).

**Edge cases covered:** minimum one address enforced on create _and_ edit; removing the last address blocked; duplicate (name + email/phone) is a soft warn, not a hard block.
