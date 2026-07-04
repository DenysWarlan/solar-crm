---
epic: 1
story: 1.4
title: Role-based access control guard
frs: [FR-2, AD-5, NFR-3]
---

# Story 1.4: Role-based access control guard

As the platform,
I want a single server-side `requireRole()` guard sourced from one permission matrix,
So that authorization is enforced at the API layer, not just hidden in the UI (FR-2, AD-5, NFR-3).

**Acceptance Criteria:**

**Given** the §10 permission matrix and one role per user
**When** any Server Action runs
**Then** `requireRole()` validates the current request's role before side-effects, denying with 403 semantics when unauthorized
**And** a role change takes effect on the user's next request (re-read per request, not cached to session)
**And** UI hides controls the role lacks, but hiding is cosmetic — the server independently rejects the action
**Given** a deactivated user with a still-valid session cookie
**When** they call a guarded action
**Then** the guard rejects it (active-status checked alongside role).

**Edge cases covered:** UI hiding is cosmetic — server independently rejects; role change effective next request (not cached to session); deactivated user with valid cookie rejected.
