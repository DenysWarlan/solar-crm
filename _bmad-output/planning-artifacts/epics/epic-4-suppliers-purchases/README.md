# Epic 4: Suppliers & Purchases

**Goal:** Manage suppliers (CRUD + history, archive-not-delete) and record manual purchases with snapshot-priced items; posting a purchase raises inventory transactionally and idempotently, after which the purchase is immutable.
**FRs covered:** FR-15, FR-16, FR-17, FR-18.
**Depends on:** Epic 3 (InventoryService posting API, Equipment models).
**User outcome:** Deliveries are recorded and stock rises through an auditable, non-double-posting path.

## Stories

- [Story 4.1 — Supplier CRUD with purchase history](story-4.1-supplier-crud.md)
- [Story 4.2 — Manual purchase creation with snapshot-priced items](story-4.2-purchase-create.md)
- [Story 4.3 — Purchase detail](story-4.3-purchase-detail.md)
- [Story 4.4 — Purchase → inventory posting (transactional, idempotent, immutable)](story-4.4-purchase-posting.md)
