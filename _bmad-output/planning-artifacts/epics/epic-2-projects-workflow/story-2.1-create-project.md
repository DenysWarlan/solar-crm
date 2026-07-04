---
epic: 2
story: 2.1
title: Create a project bound to a client and one of its addresses
frs: [FR-10]
---

# Story 2.1: Create a project bound to a client and one of its addresses

As a Sales Rep,
I want to create a project for a client and pick one of that client's installation addresses,
So that every project is anchored to a real site (FR-10).

**Acceptance Criteria:**

**Given** a client with 1..n addresses
**When** I create a project
**Then** a required Installation Address picker shows only that client's active addresses, capacity and initial status (New Lead) are captured, and creation is logged (actor + timestamp)
**When** the chosen address is archived or deleted between form-open and submit
**Then** submit re-validates the address still belongs to the client and is active, rejecting with a clear message otherwise
**Given** an existing project
**When** any edit is attempted
**Then** the client and address cannot be re-parented (immutable binding).

**Edge cases covered:** address archived/deleted between form-open and submit is re-validated at commit; picker shows only that client's active addresses; no re-parenting after creation.
