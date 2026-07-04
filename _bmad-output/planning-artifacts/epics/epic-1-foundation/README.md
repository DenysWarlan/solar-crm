# Epic 1: Foundation — Access, Shell & Client Book

**Goal:** Stand up the Nx-managed Next.js app and deliver a secured, role-aware operational surface — sign in, role-scoped dashboard, and a full client book — plus the cross-cutting Archive model, RBAC guard, Zod boundary, and app shell every later epic reuses.
**FRs covered:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-28.
**NFRs:** NFR-1 (list <300ms at 10k clients), NFR-3 (RBAC at API), NFR-4 (audit), NFR-5 (WCAG AA), NFR-7 (error logging).
**UX-DRs:** UX-DR1 (shell), UX-DR2 (tokens), UX-DR3 (list pattern), UX-DR4 (detail pattern), UX-DR8 (state patterns), UX-DR10 (archive UX), UX-DR11 (multi-address form), UX-DR13 (a11y floor).
**User outcome:** A signed-in user works a real client list end-to-end within a permission-enforced shell.
**Enables (not requires):** the Client + Address + ActivityLog + Archive + RBAC substrate that Projects, Equipment, Suppliers, and Admin build on.

## Stories

- [Story 1.1 — Scaffold the Nx Next.js app and base layout](story-1.1-scaffold-app.md)
- [Story 1.2 — Email/password authentication with sessions and rate-limiting](story-1.2-authentication.md)
- [Story 1.3 — Session revalidation, deactivation cutoff, and Admin password reset](story-1.3-session-revalidation-reset.md)
- [Story 1.4 — Role-based access control guard](story-1.4-rbac-guard.md)
- [Story 1.5 — App shell: role-filtered sidebar and top bar](story-1.5-app-shell.md)
- [Story 1.6 — Cross-cutting Archive model](story-1.6-archive-model.md)
- [Story 1.7 — Client list with server-side pagination, sort, search, filters](story-1.7-client-list.md)
- [Story 1.8 — Create/edit Client with 1..n installation addresses](story-1.8-client-create-edit.md)
- [Story 1.9 — Client detail with activity history](story-1.9-client-detail.md)
- [Story 1.10 — Role-scoped dashboard overview](story-1.10-dashboard.md)
