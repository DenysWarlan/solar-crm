---
epic: 6
story: 6.6
title: General settings with currency lock
frs: [FR-27, AD-8]
---

# Story 6.6: General settings with currency lock

As an Admin,
I want to configure company info, thresholds, and defaults,
So that the platform reflects our operation (FR-27, AD-8).

**Acceptance Criteria:**

**Given** the settings screen
**When** I edit company info, low-stock thresholds, or reporting defaults
**Then** changes are validated (Zod) and applied, with threshold changes reflected in inventory low-stock flags
**Given** any monetary data already exists
**When** I open currency
**Then** the default-currency field is disabled/locked (currency cannot silently change the meaning of stored Decimals)
**Given** no monetary data exists yet
**When** I set currency
**Then** it is editable and becomes the locked default once money data is created.

**Edge cases covered:** default-currency locked once any monetary data exists; editable only until first money row; low-stock threshold changes reflected in inventory flags.
