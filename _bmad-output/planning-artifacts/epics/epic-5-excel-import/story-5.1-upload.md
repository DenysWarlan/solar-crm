---
epic: 5
story: 5.1
title: Upload, sheet selection, and early rejection
frs: [FR-19, UX-DR7]
---

# Story 5.1: Upload, sheet selection, and early rejection

As a Warehouse Manager,
I want to upload a spreadsheet and pick the worksheet,
So that I can start a bulk import from the right data (FR-19, UX-DR7).

**Acceptance Criteria:**

**Given** the import wizard Upload step
**When** I upload a file
**Then** only .xlsx/.xls within the size and row caps are accepted, and I can select a worksheet in multi-sheet files
**When** the file is empty, headers-only, or missing required columns
**Then** it is rejected before preview with a clear reason
**When** the file is password-protected or corrupt
**Then** the parse error is caught and surfaced (no crash); the byte cap is enforced before parsing to prevent OOM
**And** I choose a duplicate policy (skip vs treat-as-new) on this step.

**Edge cases covered:** empty/headers-only/missing-columns rejected before preview; password-protected/corrupt file caught (no crash); byte cap enforced pre-parse to avoid OOM; format + size + row caps enforced.
