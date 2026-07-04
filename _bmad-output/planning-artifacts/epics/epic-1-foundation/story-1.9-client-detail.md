---
epic: 1
story: 1.9
title: Client detail with activity history
frs: [FR-6, UX-DR4, NFR-4]
---

# Story 1.9: Client detail with activity history

As a Sales Rep,
I want a client detail with contact, addresses, related projects, notes, and a chronological activity log,
So that I have full context on the account (FR-6, UX-DR4, NFR-4).

**Acceptance Criteria:**

**Given** a client
**When** I open detail
**Then** tabs show Overview (contact + addresses), Projects, Notes, and Activity
**And** the Activity tab lists changes in reverse-chronological order, each with actor + timestamp
**Given** an archived client still referenced by a project
**When** I view it
**Then** the detail renders with an "Archived" badge and an Unarchive action, and its projects remain reachable
**Given** an archived installation address
**When** I create/edit a project for this client
**Then** archived addresses are excluded from the address picker.

**Edge cases covered:** archived-but-referenced client still renders with badge + Unarchive and keeps projects reachable; archived addresses excluded from the project picker.
