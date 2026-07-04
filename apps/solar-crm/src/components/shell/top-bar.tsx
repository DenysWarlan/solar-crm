'use client';

import { Search, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Role } from '@/lib/rbac';
import { signOutAction } from './actions';

/**
 * Sticky top bar (UX-DR1): global search over clients/projects/equipment, the
 * signed-in user with their role, and sign-out. Search is presentational until
 * the list surfaces it targets exist; it stays keyboard-focusable and labelled.
 */
export function TopBar({
  email,
  name,
  role,
}: {
  email: string;
  name: string | null;
  role: Role;
}) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-4 border-b border-border bg-background px-4">
      <form
        role="search"
        className="relative hidden max-w-md flex-1 sm:block"
        onSubmit={(e) => e.preventDefault()}
      >
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search clients, projects, and equipment"
          placeholder="Search clients, projects, equipment…"
          className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        />
      </form>

      <div className="ml-auto flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium leading-tight">{name ?? email}</p>
          <p className="text-xs leading-tight text-muted-foreground">
            <span className="sr-only">Role: </span>
            {role}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
        >
          {(name ?? email).slice(0, 1).toUpperCase()}
        </span>
        <form action={signOutAction}>
          <Button type="submit" variant="outline" size="sm">
            <LogOut className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </form>
      </div>
    </header>
  );
}
