---
name: Solar Installation CRM
status: final
created: 2026-07-01
updated: 2026-07-01
sources:
  - '_bmad-output/planning-artifacts/prds/prd-solar-crm-2026-07-01/prd.md'
  - '_bmad-output/planning-artifacts/architecture/architecture-solar-crm-2026-07-01/ARCHITECTURE-SPINE.md'
companions:
  - 'DESIGN.md'
---

# Experience — Solar Installation CRM

Visual identity lives in `DESIGN.md`; this spine references its tokens by name as `{token}`. On any conflict with a mock or import, both spines win.

## Foundation

- **Form-factor:** responsive **desktop-first web** admin panel. Primary surface is a ≥1280px desktop browser; layout degrades gracefully to tablet (sidebar collapses to icon rail; tables gain horizontal scroll). Not a native or installer-facing mobile app (PRD §5).
- **UI system:** shadcn/ui + Tailwind CSS 4. This spine specifies only the _behavioral_ delta over shadcn defaults; visual specs are in `DESIGN.md`.
- **App shell:** persistent left sidebar + sticky top bar + content region (`DESIGN.md` › Layout).
- **Roles:** the UI is role-aware (PRD §10). Nav items and in-page controls are hidden when the User's Role lacks the capability — but hiding is cosmetic; the server enforces (architecture AD-5).

## Information Architecture

Left-sidebar primary navigation (role-filtered), grouped:

- **Overview** → Dashboard
- **Sales** → Clients, Projects
- **Warehouse** → Equipment, Inventory, Suppliers, Purchases
- **Operations** → Calendar, Teams, Documents
- **Insights** → Reports
- **Admin** → Settings _(Admin only)_

Top bar: global search (clients/projects/equipment), current user + role menu, sign-out.

Surface inventory (every PRD need maps to a surface; every surface has a journey that reaches it):

| Surface                 | Type                                                                            | Serves                   | Key journey |
| ----------------------- | ------------------------------------------------------------------------------- | ------------------------ | ----------- |
| Login                   | full-page                                                                       | FR-1                     | all         |
| Dashboard               | metric grid                                                                     | FR-3                     | UJ-4        |
| Clients list            | list                                                                            | FR-4                     | UJ-1        |
| Client detail           | detail (tabs: Overview, Projects, Notes, Activity)                              | FR-5, FR-6               | UJ-1        |
| Projects list           | list (grouped by status)                                                        | FR-7                     | UJ-1, UJ-2  |
| Project detail          | detail (tabs: Overview, Equipment, Documents, Notes, Activity) + status stepper | FR-8, FR-9, FR-10, FR-24 | UJ-1, UJ-2  |
| Equipment catalog       | list (filter by category)                                                       | FR-11                    | —           |
| Equipment detail        | detail                                                                          | FR-12                    | —           |
| Inventory               | list (Total/Available/Reserved)                                                 | FR-13, FR-14             | UJ-1        |
| Suppliers list + detail | list/detail (purchase history)                                                  | FR-15                    | UJ-3        |
| Purchases list + detail | list/detail                                                                     | FR-16, FR-17, FR-18      | UJ-3        |
| Excel Import            | 3-step wizard                                                                   | FR-19, FR-20, FR-21      | UJ-3        |
| Calendar                | month/week scheduler                                                            | FR-22                    | UJ-2        |
| Teams                   | list/detail (installers)                                                        | FR-23                    | UJ-2        |
| Documents               | per-project, typed                                                              | FR-24                    | UJ-2        |
| Reports                 | tabbed analytics + charts                                                       | FR-25                    | UJ-4        |
| Settings                | Users, Roles, General                                                           | FR-26, FR-27             | —           |

## Voice and Tone

Microcopy is plain, operational, and reassuring — the tone of a colleague who keeps the warehouse straight. Buttons are verbs (`Create Client`, `Send Offer`, `Confirm Import`). Empty states explain the next action (`No projects yet — create one from a client`). Errors are specific and blame the data, not the user (`Row 14: unit price must be a number`). Confirmations for irreversible/inventory-affecting actions state the consequence (`Marking Contract Signed will reserve 24 panels from stock. Continue?`).

## Component Patterns (behavioral)

- **List page pattern:** header (title + count + primary action) → filter/search bar → TanStack Table (server pagination, sortable columns, sticky header) → row click opens detail. Bulk selection only where an action exists.
- **Detail page pattern:** header (name + status badge + action menu) → tab strip → tabbed content. Edit opens a right **Sheet** (keeps list/detail context) or inline for single fields.
- **Status stepper (Projects):** horizontal 8-node stepper showing the workflow; current node highlighted, completed nodes filled, `Cancelled` shown as a terminal red state. Advancing is a guarded action (see State Patterns). Backward is offered only one step and only _before_ `Contract Signed`; `Completed`/`Cancelled` are terminal and expose no transition (correcting them is an Admin stock-adjustment path, not a stepper move).
- **Assigned-equipment picker:** searchable equipment select showing live **Available Quantity** inline; adding a line shows a running total cost at the **snapshotted** price. Warns (warning color) if a chosen quantity exceeds available. **Archived** equipment is excluded from the picker.
- **Selection pickers generally:** archived Clients/Suppliers/Equipment never appear in create/assign pickers (they remain visible in history with an "Archived" badge).
- **Import wizard:** stepper Upload → Preview & Validate → Confirm. Upload step lets the user pick the worksheet (multi-sheet files) and choose a duplicate policy (skip vs treat-as-new). Cannot advance to Confirm while blocking errors exist unless the user explicitly chooses "import valid rows only."
- **Metric card:** label + large tabular number + optional trend sparkline; clickable to the underlying list/report.

## State Patterns

Every data surface specifies: **loading** (skeleton rows/cards), **empty** (guidance + primary action), **error** (retry + message), **populated**, and where relevant **partial/optimistic**.

- **Loading:** skeletons matching final layout; never a blank flash. Server Actions show a pending state on the triggering control.
- **Empty:** purposeful copy + the create action (e.g., empty Inventory → "Add equipment to start tracking stock").
- **Error:** inline for form/field (Zod messages under fields); toast for action failures; full-surface error with retry for load failures.
- **Guarded transitions:** a project status change that reserves or consumes stock opens a confirm dialog stating the inventory effect (architecture AD-3/AD-4). If Available is insufficient at `Contract Signed`, the action is **blocked** with a shortfall message linking to Purchases (PRD UJ-1 edge case).
- **Import validation state:** the Preview table marks invalid rows in danger color with a per-row reason; a summary banner counts valid/invalid; Confirm is disabled until resolved or "valid rows only" chosen; wholesale-invalid files import nothing (PRD UJ-3 edge case).
- **Low stock:** inventory rows below threshold show a warning badge; the item surfaces in Dashboard and Reports.
- **Archive pattern:** "Delete" in action menus switches to **"Archive"** (with confirmation) when the server determines a record has references. Archived records show a muted `"Archived"` badge in list rows; they are excluded from default list queries but revealed by an **"Include archived"** filter toggle (Clients, Equipment, Suppliers lists). Unarchive is available from the archived record's detail.
- **Concurrency/stock retry:** if a project status transition is rejected because another request changed the stock first, a toast appears: "Stock changed — refresh and try again." No partial state is committed.
- **Last-Admin guard:** in Settings → Users, deactivating or role-removing the last active Admin shows an inline error: "You can't remove the last Admin account." The action button is also disabled with a tooltip; it becomes re-enabled once a second Admin exists.

## Interaction Primitives

- **Navigation:** single click on nav or table row; browser back returns to prior list with filters preserved.
- **Create/Edit:** right Sheet slide-over; Save shows pending → success toast → list refresh. Cancel/Esc closes with a dirty-check confirm.
- **Multi-address Client form:** the Client create/edit Sheet has an **Installation Addresses** section (1..n). Address rows can be added inline. When creating a Project for that Client, a required **Installation Address** picker shows only that Client's addresses.
- **Confirm:** Dialog for destructive (delete) and inventory-affecting (status change, import apply, purchase post) actions.
- **Calendar:** click a day to schedule; drag a planned project onto a date; click an event to open the project; assign a team from the event popover.
- **Search:** debounced top-bar search; per-list filter bar with instant client filter over the current page and server filter for the full set.
- **Feedback:** every mutation ends in a toast (success or error). No silent success.

## Accessibility Floor

Target **WCAG 2.1 AA** (PRD NFR). Behavioral requirements:

- Full keyboard operability: tab order follows visual order; all actions reachable without a mouse; visible focus ring ({primary}).
- Dialogs/Sheets trap focus and restore it on close; Esc closes.
- Tables use proper header semantics; sortable headers announce sort state; row actions are keyboard-reachable.
- Status is never conveyed by color alone — badges pair color with a text label (e.g., a red "Cancelled" pill, not just red).
- Form fields have associated labels; errors are programmatically linked (`aria-describedby`) and announced.
- Charts (Recharts) have an accessible summary/table fallback.

## Key Flows

- **KF-1 — Marta converts a lead to a scheduled install (realizes UJ-1).**
  Marta opens **Clients**, clicks **Create Client**, fills the Sheet (name, contact, and at least one **Installation Address**), saves → toast. From the client's **Projects** tab she creates a Project (8 kWp, `New Lead`) and picks the installation address from a dropdown of that client's addresses. On **Project detail → Equipment** she adds panels/inverter/mounting; each line shows live Available Quantity. She advances the status stepper `New Lead → Contacted → Offer Sent`. **Climax:** she clicks **Contract Signed**; a confirm dialog states "reserve 20 panels + 1 inverter from stock" → she confirms → stock moves Available→Reserved, status advances, activity logged. The project is now schedulable.

- **KF-2 — Kai schedules the week and assigns a crew (realizes UJ-2).**
  Kai opens **Calendar**, sees `Installation Planned` projects in a side rail, drags one onto Thursday. An event popover asks for a **Team**; he picks Crew A (a double-booking attempt is flagged). **Climax:** on the install date the project auto-reflects `In Progress`; when done Kai marks **Completed** → reserved stock is consumed, Warranty document slot unlocks, activity logged.

- **KF-3 — Dana bulk-imports a delivery (realizes UJ-3).**
  Dana opens **Purchases → Import**, uploads the `.xlsx`. **Preview & Validate** shows 200 rows; 6 are flagged red (bad price, unknown model). She fixes/maps them, or chooses "import valid rows only." **Climax:** she clicks **Confirm Import**; one atomic apply creates the Purchase and raises inventory Total/Available; a summary toast reports "194 imported, 6 skipped." Reps immediately see new availability.

## Responsive & Platform

Desktop-first. At tablet width the sidebar collapses to a 64px icon rail and detail tabs may scroll; tables gain horizontal scroll with the first column pinned. Below tablet the app remains usable for read/light-edit but is not optimized for field data entry (out of scope, PRD §5). Dark mode available via shadcn tokens.
