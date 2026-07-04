'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { can, type Role } from '@/lib/rbac';
import { cn } from '@/lib/utils';
import { NAV_GROUPS } from './nav-config';

/**
 * Role-filtered primary navigation (FR-2, UX-DR1). Items are shown only when the
 * role can `read` the gating capability, so the Admin group collapses away for
 * non-Admins. Filtering here is cosmetic — the server independently rejects any
 * action via requireRole (AD-5).
 *
 * Responsive: at tablet width (< xl / 1280px) the rail is always 64px and labels
 * are hidden; on desktop a manual toggle collapses it to the same icon rail.
 */
export function Sidebar({ role }: { role: Role }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => can(role, item.capability, 'read')),
  })).filter((group) => group.items.length > 0);

  return (
    <aside
      className={cn(
        'flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200',
        collapsed ? 'w-16' : 'w-16 xl:w-64'
      )}
    >
      <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
          <span className="text-sm font-bold">S</span>
        </div>
        <span
          className={cn(
            'truncate text-sm font-semibold',
            collapsed ? 'hidden' : 'hidden xl:inline'
          )}
        >
          Solar CRM
        </span>
      </div>

      <nav
        aria-label="Primary"
        className="flex-1 space-y-4 overflow-y-auto px-2 py-4"
      >
        {groups.map((group) => (
          <div key={group.label}>
            <p
              className={cn(
                'px-2 pb-1 text-xs font-medium uppercase tracking-wider text-sidebar-foreground/50',
                collapsed ? 'sr-only' : 'sr-only xl:not-sr-only'
              )}
            >
              {group.label}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active =
                  pathname === item.href ||
                  pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                const labelHidden = collapsed ? 'hidden' : 'hidden xl:inline';
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      title={item.label}
                      className={cn(
                        'flex items-center gap-3 rounded-md px-2.5 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar',
                        // Active state uses background + a left accent bar, never
                        // color alone (UX-DR13).
                        active
                          ? 'bg-sidebar-accent font-medium text-sidebar-foreground before:mr-0.5 before:h-5 before:w-1 before:rounded-full before:bg-sidebar-primary before:content-[""]'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span className={labelHidden}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground/80 outline-none hover:bg-sidebar-accent/60 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <span className={collapsed ? 'hidden' : 'hidden xl:inline'}>
            Collapse
          </span>
        </button>
      </div>
    </aside>
  );
}
