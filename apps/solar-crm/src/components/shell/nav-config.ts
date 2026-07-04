import {
  LayoutDashboard,
  Users,
  FolderKanban,
  Package,
  Boxes,
  Truck,
  ShoppingCart,
  Calendar,
  UsersRound,
  FileText,
  BarChart3,
  Settings,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import type { Capability } from '@/lib/rbac';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** The RBAC capability that gates this item; shown when the role can read it. */
  capability: Capability;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/**
 * The information architecture from EXPERIENCE.md. Visibility of each item is
 * derived from the one RBAC matrix (a role sees an item when it can `read` the
 * capability), so the Admin group appears for Admin only — no hardcoded role
 * lists here. This is navigation (cosmetic); the server still enforces every
 * action via `requireRole` (AD-5).
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, capability: 'dashboard' },
    ],
  },
  {
    label: 'Sales',
    items: [
      { label: 'Clients', href: '/clients', icon: Users, capability: 'clients' },
      { label: 'Projects', href: '/projects', icon: FolderKanban, capability: 'projects' },
    ],
  },
  {
    label: 'Warehouse',
    items: [
      { label: 'Equipment', href: '/equipment', icon: Package, capability: 'equipment' },
      { label: 'Inventory', href: '/inventory', icon: Boxes, capability: 'inventory' },
      { label: 'Suppliers', href: '/suppliers', icon: Truck, capability: 'suppliers' },
      { label: 'Purchases', href: '/purchases', icon: ShoppingCart, capability: 'purchases' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Calendar', href: '/calendar', icon: Calendar, capability: 'calendar' },
      { label: 'Teams', href: '/teams', icon: UsersRound, capability: 'calendar' },
      { label: 'Documents', href: '/documents', icon: FileText, capability: 'documents' },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Reports', href: '/reports', icon: BarChart3, capability: 'reports' },
    ],
  },
  {
    label: 'Admin',
    items: [
      { label: 'Users', href: '/users', icon: UserCog, capability: 'settings' },
      { label: 'Settings', href: '/settings', icon: Settings, capability: 'settings' },
    ],
  },
];
