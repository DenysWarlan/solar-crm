# Epic 5: Excel Bulk Import

**Goal:** Upload an .xlsx/.xls delivery file, pick a worksheet and duplicate policy, review a row-referenced validation preview, and confirm a single atomic, ordered, idempotent apply that raises inventory and reports a summary.
**FRs covered:** FR-19, FR-20, FR-21.
**Depends on:** Epic 3 (Equipment/Inventory), Epic 4 (Purchase posting). **AD-7** (parse-then-apply).
**UX-DRs:** UX-DR7 (import wizard).
**User outcome:** A 200-row delivery becomes inventory in one all-or-nothing confirmed batch.

## Stories

- [Story 5.1 — Upload, sheet selection, and early rejection](story-5.1-upload.md)
- [Story 5.2 — Validation and row-referenced error report](story-5.2-validation.md)
- [Story 5.3 — Confirmation and atomic ordered apply](story-5.3-confirm-apply.md)
