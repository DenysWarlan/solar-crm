---
epic: 1
story: 1.2
title: Email/password authentication with sessions and rate-limiting
frs: [FR-1, NFR-3]
---

# Story 1.2: Email/password authentication with sessions and rate-limiting

As a CRM user,
I want to sign in with email and password and stay signed in,
So that only authenticated staff reach the application (FR-1).

**Acceptance Criteria:**

**Given** a seeded user with a hashed password
**When** they submit correct credentials
**Then** an Auth.js session is created, persisted, and they land on the dashboard
**And** passwords are stored hashed (never plaintext), and all mutations require an authenticated session (NFR-3)
**Given** repeated failed logins from the same identifier/IP
**When** a threshold is exceeded
**Then** further attempts are rate-limited with a generic retry message
**Given** an unknown or archived email at login
**When** credentials are submitted
**Then** the response is identical to a wrong-password response (no user enumeration).

**Edge cases covered:** brute-force rate-limiting threshold; unknown/archived email at login returns wrong-password parity (no enumeration); passwords only ever stored hashed.
