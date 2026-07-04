---
epic: 5
story: 5.2
title: Validation and row-referenced error report
frs: [FR-20, UX-DR7, UX-DR13]
---

# Story 5.2: Validation and row-referenced error report

As a Warehouse Manager,
I want each problematic row flagged with a reason,
So that I can fix the data before committing (FR-20).

**Acceptance Criteria:**

**Given** a parsed sheet
**When** validation runs
**Then** each row is checked for malformed numbers, unknown models, bad category, formula/merged cells, and locale-formatted numbers, with a per-row reason and a valid/invalid summary banner
**Given** duplicates
**When** detected
**Then** in-file duplicates are resolved before DB duplicates, and the chosen duplicate policy is applied with a defined precedence (no row both skipped and imported)
**And** invalid rows are marked in danger color with an accessible per-row reason (UX-DR7, UX-DR13).

**Edge cases covered:** in-file duplicates resolved before DB duplicates with defined policy precedence (no row both skipped and imported); formula/merged cells and locale-formatted numbers flagged; per-row reason is accessible, not color-only.
