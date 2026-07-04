---
epic: 6
story: 6.4
title: Analytical reports
frs: [FR-25, UX-DR9, UX-DR13]
---

# Story 6.4: Analytical reports

As a Manager,
I want reports on projects, inventory value/low-stock, purchase spend, and revenue,
So that I can measure the business (FR-25, UX-DR9, UX-DR13).

**Acceptance Criteria:**

**Given** available data
**When** I open a report
**Then** it renders project stats, inventory value + low-stock, purchase spend, and snapshot-based revenue, with charts that have an accessible table fallback
**When** a report has no data in range
**Then** an empty state is shown rather than a broken chart
**When** the date range is large
**Then** results are bucketed for performance
**And** revenue sums assume the single locked currency and guard any pre-lock mixed-currency data.

**Edge cases covered:** empty-range shows empty state, not a broken chart; large ranges bucketed for performance; pre-lock mixed-currency data guarded; charts have accessible table fallback.
