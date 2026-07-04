---
epic: 1
story: 1.1
title: Scaffold the Nx Next.js app and base layout
frs: [AD-1, AD-2, AD-6, AD-9]
---

# Story 1.1: Scaffold the Nx Next.js app and base layout

As a developer,
I want the `solar-crm` Next.js app scaffolded inside the existing Nx workspace with Tailwind, shadcn/ui, Prisma, and Auth.js wired,
So that every later story builds on a running, conventions-aligned foundation (AD-1).

**Acceptance Criteria:**

**Given** the Nx 23 workspace with React 19 pinned
**When** the app is generated via `nx g @nx/next:app solar-crm` and dependencies are added
**Then** `nx build solar-crm` and `nx lint solar-crm` pass, Tailwind 4 + shadcn/ui render a themed page, and Prisma connects to PostgreSQL 16 via a migration-ready schema
**And** the layered boundary is enforced by structure — UI imports domain services, never Prisma (AD-2)
**And** an empty ActivityLog model and a shared Zod setup exist for later stories to extend (AD-6, AD-9)
**And** the app is a new Nx-managed app, not a standalone repo, and does not modify unrelated workspace projects.

**Edge cases covered:** scaffold must not mutate unrelated workspace projects; layered boundary enforced at structure level (UI never imports Prisma).
