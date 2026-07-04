'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import {
  createTeam,
  renameTeam,
  deleteTeam,
  setTeamMembers,
  createInstaller,
  deleteInstaller,
  assignTeamToProject,
  unassignProject,
  TeamsError,
} from '@/modules/teams/teams.service';

export interface ActionResult {
  ok: boolean;
  error?: string;
}

/** Teams management is gated on `calendar:<action>` (Admin + Operations Manager). */
async function authorize(action: 'create' | 'update' | 'delete'): Promise<
  { actor: { id: string } } | { error: string }
> {
  try {
    const actor = await requireRole('calendar', action);
    return { actor };
  } catch (err) {
    if (err instanceof AuthorizationError) return { error: 'Not authorized.' };
    throw err;
  }
}

function revalidate() {
  revalidatePath('/teams');
  revalidatePath('/calendar');
}

async function run(
  action: 'create' | 'update' | 'delete',
  fn: (actorId: string) => Promise<unknown>,
): Promise<ActionResult> {
  const auth = await authorize(action);
  if ('error' in auth) return { ok: false, error: auth.error };
  try {
    await fn(auth.actor.id);
    revalidate();
    return { ok: true };
  } catch (err) {
    if (err instanceof TeamsError) return { ok: false, error: err.message };
    throw err;
  }
}

export async function createTeamAction(name: string): Promise<ActionResult> {
  return run('create', (actorId) => createTeam(name, actorId));
}

export async function renameTeamAction(id: string, name: string): Promise<ActionResult> {
  return run('update', (actorId) => renameTeam(id, name, actorId));
}

export async function deleteTeamAction(id: string): Promise<ActionResult> {
  return run('delete', (actorId) => deleteTeam(id, actorId));
}

export async function setTeamMembersAction(
  teamId: string,
  installerIds: string[],
): Promise<ActionResult> {
  return run('update', (actorId) => setTeamMembers(teamId, installerIds, actorId));
}

export async function createInstallerAction(name: string): Promise<ActionResult> {
  return run('create', (actorId) => createInstaller(name, actorId));
}

export async function deleteInstallerAction(id: string): Promise<ActionResult> {
  return run('delete', (actorId) => deleteInstaller(id, actorId));
}

export async function assignTeamAction(
  projectId: string,
  teamId: string,
): Promise<ActionResult> {
  return run('update', (actorId) => assignTeamToProject(projectId, teamId, actorId));
}

export async function unassignProjectAction(projectId: string): Promise<ActionResult> {
  return run('update', (actorId) => unassignProject(projectId, actorId));
}
