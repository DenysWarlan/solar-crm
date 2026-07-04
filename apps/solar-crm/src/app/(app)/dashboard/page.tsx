import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/modules/auth/session.service';
import { can } from '@/lib/rbac';
import { getDashboardMetrics } from '@/modules/dashboard/dashboard.service';
import { MetricCards } from './metric-cards';
import { ResetPasswordRequest } from './reset-password-request';

export const metadata: Metadata = {
  title: 'Dashboard · Solar Installation CRM',
};

export default async function DashboardPage() {
  // Authoritative per-request re-check (AD-11); the shell layout also guards,
  // but the page needs the role to scope the metric cards and Admin panel.
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const metrics = await getDashboardMetrics();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-muted-foreground">
          Signed in as{' '}
          <span className="font-medium text-foreground">{user.role}</span> — here is
          what your role cares about at a glance.
        </p>
      </div>

      <MetricCards role={user.role} metrics={metrics} />

      {/* Cosmetic hide only: the server re-checks this exact permission in
          requestResetAction via requireRole('settings','update'). */}
      {can(user.role, 'settings', 'update') ? <ResetPasswordRequest /> : null}
    </div>
  );
}
