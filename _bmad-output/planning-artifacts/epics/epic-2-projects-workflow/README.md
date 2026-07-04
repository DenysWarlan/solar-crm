# Epic 2: Projects & Governed Workflow

**Goal:** Create projects bound to a client + address, browse/filter them grouped by status, manage equipment lines at snapshot price, and drive the 8-node governed workflow whose transitions reserve/consume/release stock and log in one transaction.
**FRs covered:** FR-7, FR-8, FR-9, FR-10.
**Cross-epic contract:** the reserve/consume/release calls in Story 2.5 target the InventoryService contract (AD-3) implemented in Epic 3 Story 3.4; Stories 2.1–2.4 stand alone without it.
**UX-DRs:** UX-DR5 (status stepper), UX-DR6 (equipment picker).
**User outcome:** A lead is converted to a stock-reserving signed contract through a guarded stepper.
**Depends on:** Epic 1 (client/address/RBAC/shell). Consumes InventoryService reservation API delivered in Epic 3.

## Stories

- [Story 2.1 — Create a project bound to a client and one of its addresses](story-2.1-create-project.md)
- [Story 2.2 — Project list grouped by status](story-2.2-project-list.md)
- [Story 2.3 — Project detail, equipment picker, and total cost](story-2.3-project-detail-equipment.md)
- [Story 2.4 — Status stepper: non-inventory transitions](story-2.4-stepper-non-inventory.md)
- [Story 2.5 — Inventory-affecting transitions: reserve, consume, release](story-2.5-inventory-transitions.md)
