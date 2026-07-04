import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import {
  listTeams,
  listInstallers,
  listAssignableProjects,
} from '@/modules/teams/teams.service';
import { TeamsBoard } from './teams-board';

export const metadata: Metadata = {
  title: 'Teams · Solar Installation CRM',
};

/**
 * Teams, installers, and crew assignment (FR-23). Read-gated on `calendar:read`;
 * every mutation is additionally gated on `calendar:update`/`create`/`delete`
 * (Admin + Operations Manager) at the Server Action. Read-only roles see the
 * rosters and assignments without the controls.
 */
export default async function TeamsPage() {
  let actor;
  try {
    actor = await requireRole('calendar', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const canManage = can(actor.role, 'calendar', 'update');
  const [teams, installers, projects] = await Promise.all([
    listTeams(),
    listInstallers(),
    listAssignableProjects(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Teams</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Installation crews and scheduling assignments
        </p>
      </div>

      <TeamsBoard
        teams={teams}
        installers={installers}
        projects={projects}
        canManage={canManage}
      />
    </div>
  );
}
