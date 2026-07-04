---
epic: 4
story: 4.3
title: Purchase detail
frs: [FR-17]
---

# Story 4.3: Purchase detail

As a Warehouse Manager,
I want a purchase detail showing items, quantities, prices, supplier, date, and total,
So that I can verify a delivery record (FR-17).

**Acceptance Criteria:**

**Given** a purchase
**When** I open detail
**Then** it shows each item (model, qty, snapshot unit price), supplier, date, and a computed total
**And** the total uses snapshot prices and is stable regardless of later catalog price changes or model archival.

**Edge cases covered:** total uses snapshot prices, stable under later catalog price change or model archival.
