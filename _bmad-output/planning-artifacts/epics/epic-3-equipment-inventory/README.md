# Epic 3: Equipment Catalog & Inventory Integrity

**Goal:** Browse/filter the equipment catalog, manage equipment models (each auto-creating a 1:1 inventory item at zero), view live Total/Available/Reserved with low-stock, and deliver the InventoryService that is the sole, row-locked owner of stock and its three invariants.
**FRs covered:** FR-11, FR-12, FR-13, FR-14.
**NFRs:** NFR-2 (all inventory mutations transactional; Total=Available+Reserved holds after every op).
**User outcome:** Stock is trackable and correct; equipment is catalogued and archivable.
**Enables (not requires):** InventoryService reservation/consumption/release API used by Epic 2 workflow and Epic 4 posting.

## Stories

- [Story 3.1 — Equipment catalog with category filter](story-3.1-catalog.md)
- [Story 3.2 — Equipment model CRUD with 1:1 inventory item](story-3.2-equipment-crud.md)
- [Story 3.3 — Inventory view with low-stock indicator](story-3.3-inventory-view.md)
- [Story 3.4 — InventoryService: reservation, consumption, release engine](story-3.4-inventory-service.md)
- [Story 3.5 — Manual inventory correction](story-3.5-manual-correction.md)
