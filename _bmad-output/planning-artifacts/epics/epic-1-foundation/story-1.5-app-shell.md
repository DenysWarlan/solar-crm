---
epic: 1
story: 1.5
title: App shell — role-filtered sidebar and top bar
frs: [FR-2, UX-DR1, UX-DR2, UX-DR13]
---

# Story 1.5: App shell — role-filtered sidebar and top bar

As a CRM user,
I want a collapsible left sidebar grouped by area and a sticky top bar with search and my role menu,
So that I can navigate only to what my role permits (FR-2, UX-DR1, UX-DR2, UX-DR13).

**Acceptance Criteria:**

**Given** my role and the nav groups (Overview/Sales/Warehouse/Operations/Insights/Admin)
**When** the shell renders
**Then** only nav items my role permits are shown, Admin group appears for Admin only, and the sidebar collapses to a 64px icon rail at tablet width
**And** the top bar shows global search (clients/projects/equipment), my user + role, and sign-out
**And** the shell meets the a11y floor — full keyboard operability, visible focus ring, status never by color alone (UX-DR13)
**And** solar-amber primary + slate tokens and dark mode are applied via shadcn tokens (UX-DR2).

**Edge cases covered:** role-filtered nav hides Admin group for non-Admins; sidebar degrades to icon rail at tablet width; status never conveyed by color alone.
