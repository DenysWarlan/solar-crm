import { redirect } from 'next/navigation';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { listUsers, activeAdminCount } from '@/modules/users/users.service';
import { UsersManager } from './users-manager';

export const metadata = { title: 'Users · Solar Installation CRM' };

export default async function UsersPage() {
  let actor;
  try {
    actor = await requireRole('settings', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const [users, adminCount] = await Promise.all([listUsers(), activeAdminCount()]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Users &amp; roles</h1>
        <p className="text-sm text-muted-foreground">
          Create accounts, assign roles, and deactivate access. Role and status
          changes take effect on the user&apos;s next request.
        </p>
      </div>
      <UsersManager
        users={users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() }))}
        activeAdminCount={adminCount}
        currentUserId={actor.id}
      />
    </div>
  );
}
