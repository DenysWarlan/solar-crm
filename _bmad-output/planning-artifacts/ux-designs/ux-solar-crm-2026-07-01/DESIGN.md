---
name: Solar Installation CRM
status: final
created: 2026-07-01
updated: 2026-07-01
extends: shadcn/ui + Tailwind CSS 4 (default token system)
colors:
  primary: '#F59E0B' # solar amber — primary actions, active nav, focus
  primary-foreground: '#1A1305'
  secondary: '#0F172A' # slate 900 — headers, sidebar
  accent: '#0EA5E9' # sky — links, secondary emphasis
  background: '#FFFFFF'
  surface: '#F8FAFC' # slate 50 — page background, cards on white
  foreground: '#0F172A'
  muted: '#64748B' # slate 500 — secondary text
  border: '#E2E8F0' # slate 200
  success: '#16A34A' # in-stock, completed
  warning: '#D97706' # low stock, needs attention
  danger: '#DC2626' # errors, out of stock, cancelled, delete
  info: '#0284C7'
typography:
  font-sans: 'Inter, system-ui, sans-serif'
  font-mono: 'JetBrains Mono, ui-monospace, monospace'
  scale: '12 / 14 / 16 / 18 / 20 / 24 / 30 / 36'
  weight-body: 400
  weight-medium: 500
  weight-heading: 600
rounded:
  base: '0.5rem' # cards, inputs, buttons (shadcn --radius)
  sm: '0.25rem'
  full: '9999px' # badges, avatars
spacing:
  base: '4px' # 4/8/12/16/24/32/48 rhythm
  page-padding: '24px'
  card-padding: '16px'
components:
  - button
  - input
  - select
  - table
  - badge
  - card
  - dialog
  - sheet
  - tabs
  - calendar
  - toast
  - dropdown-menu
  - form
---

# Design — Solar Installation CRM

## Brand & Style

Professional, data-dense enterprise admin panel — the visual register of a trustworthy operations tool, not a marketing site. It should feel calm and legible under heavy daily use. The **solar-amber** primary signals the energy domain and marks the single most important action on any screen; everything else stays in a restrained slate neutral so the amber never competes with itself. Generous whitespace and clear typographic hierarchy keep dense tables and forms scannable. Voice of the visuals: competent, quiet, precise.

## Colors

Extends shadcn/ui semantic tokens. **Amber `#F59E0B`** is the primary (CTAs, active nav item, focus rings). Slate is the neutral spine (`#0F172A` foreground/sidebar, `#64748B` muted text, `#E2E8F0` borders, `#F8FAFC` page surface).

Status semantics (used consistently for project status, stock, and validation):

- **Success/green `#16A34A`** — in stock, `Completed`.
- **Warning/amber-600 `#D97706`** — low stock, needs attention, `Offer Sent`/`In Progress` mid-states.
- **Danger/red `#DC2626`** — out of stock, `Cancelled`, destructive actions, validation errors.
- **Muted/slate** — `New Lead`, neutral/idle.

Dark mode is supported through shadcn's dark token set; amber primary and status colors carry over.

## Typography

**Inter** for all UI. Weights: 400 body, 500 for table headers / labels / buttons, 600 for headings. Type scale 12–36px. Tabular numerals for all quantity, price, capacity (kWp), and date columns so figures align in tables. **JetBrains Mono** for IDs, SKUs, and raw import cell values.

## Layout & Spacing

4px base rhythm (4/8/12/16/24/32/48). App shell: fixed left **sidebar** (256px, collapsible to 64px icon rail) + sticky **top bar** (56px) + scrollable content region with 24px page padding. Content max-width is fluid for tables (full width) but constrained (≈720px) for single-column forms. Cards use 16px padding, 12px gap in grids.

## Elevation & Depth

Mostly flat. Depth reserved for transient surfaces: dropdowns, dialogs, sheets, popovers, and toasts get a soft shadow (`shadow-md`). Cards use a 1px border rather than shadow. The sticky top bar gets a subtle bottom border, not a shadow, unless content scrolls beneath it.

## Shapes

`0.5rem` radius on buttons, inputs, cards, and dialogs. Badges and avatars are pill/`full`. Table rows are square-cornered within a rounded card container.

## Components

Built on **shadcn/ui**; DESIGN tokens above override shadcn defaults where noted, otherwise inherit.

- **Button** — primary (amber solid), secondary (slate outline), ghost (nav/toolbar), destructive (red). One primary per view region.
- **Badge** — status pills using the color semantics above (project status, stock level, document type, role).
- **Table** — TanStack Table in a bordered card; sticky header, zebra-free, 44px rows, right-aligned numeric columns, row hover highlight, row click → detail.
- **Card** — metric cards on Dashboard (label, big tabular number, delta/trend, small Recharts sparkline).
- **Dialog / Sheet** — Dialog for confirms and short forms; Sheet (right slide-over) for create/edit forms that keep list context.
- **Tabs** — detail-page section switching (e.g., Project: Overview / Equipment / Documents / Notes / Activity).
- **Calendar** — month/week installation calendar; events colored by project status, team shown on the event.
- **Form** — shadcn Form + React Hook Form; inline field errors in danger color beneath the field.
- **Toast** — success/error feedback after actions (save, import, status change).

## Do's and Don'ts

- **Do** reserve amber for the single primary action and active nav; **don't** paint multiple amber buttons in one region.
- **Do** use the status color semantics identically everywhere (a green badge always means good/complete/in-stock); **don't** invent per-screen color meanings.
- **Do** right-align and tabular-align all numbers; **don't** center-align quantities or prices.
- **Do** keep tables dense but breathable (44px rows); **don't** cram or add heavy borders between every cell.
- **Do** confirm before destructive or inventory-affecting actions; **don't** fire irreversible changes on a single click.
