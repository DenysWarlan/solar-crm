/**
 * Teams & installer-assignment domain service (FR-23, AD-2, AD-9). Only
 * `src/modules/*` may touch Prisma; the /teams UI and its Server Actions call
 * these functions.
 *
 * Core rules (FR-23):
 *  - An empty team (no members) is not assignable.
 *  - An installer already booked on a UTC install day — in *any* team — cannot be
 *    double-booked onto another project that day.
 *  - A team with a future, non-terminal assignment cannot be deleted; one with
 *    only past/terminal assignments deletes and cascades its historical rows.
 *
 * Assignment binds a team to a Project's single install day; the date/status are
 * read from the Project (single source of truth), never copied onto the crew row.
 */
import { prisma } from '@/lib/db';
import { recordActivity } from '@/modules/activity/activity.service';
import type { ProjectStatusValue } from '@/modules/projects/project.service';
import { utcDay, todayUtc } from '@/lib/calendar/grid';

export class TeamsError extends Error {}

/** Statuses whose install day a crew may still be assigned to (FR-22/FR-23). */
const ASSIGNABLE_PROJECT_STATUSES = new Set<ProjectStatusValue>([
  'InstallationPlanned',
  'InProgress',
]);

export interface InstallerSummary {
  id: string;
  name: string;
  teamCount: number;
}

export interface TeamSummary {
  id: string;
  name: string;
  members: Array<{ id: string; name: string }>;
  /** Non-terminal assignments on today-or-later — these block deletion. */
  futureAssignmentCount: number;
  assignable: boolean;
}

export interface AssignableProject {
  id: string;
  clientName: string;
  addressLine: string;
  installDate: Date;
  status: ProjectStatusValue;
  assignedTeamId: string | null;
  assignedTeamName: string | null;
}

function addressLineOf(a: { label: string | null; line1: string; city: string }): string {
  return `${a.label ? `${a.label} — ` : ''}${a.line1}, ${a.city}`;
}

/* ------------------------------------------------------------------ reads */

export async function listInstallers(): Promise<InstallerSummary[]> {
  const rows = await prisma.installer.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { memberships: true } } },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, teamCount: r._count.memberships }));
}

export async function listTeams(): Promise<TeamSummary[]> {
  const today = todayUtc();
  const rows = await prisma.team.findMany({
    orderBy: { name: 'asc' },
    include: {
      members: { include: { installer: { select: { id: true, name: true } } } },
      assignments: {
        include: { project: { select: { installDate: true, status: true } } },
      },
    },
  });
  return rows.map((t) => {
    const futureAssignmentCount = t.assignments.filter(
      (a) =>
        a.project.installDate != null &&
        a.project.installDate.getTime() >= today.getTime() &&
        a.project.status !== 'Cancelled' &&
        a.project.status !== 'Completed',
    ).length;
    const members = t.members
      .map((m) => ({ id: m.installer.id, name: m.installer.name }))
      .sort((x, y) => x.name.localeCompare(y.name));
    return {
      id: t.id,
      name: t.name,
      members,
      futureAssignmentCount,
      assignable: members.length > 0,
    };
  });
}

/**
 * Scheduled, non-terminal projects with their current crew (FR-23) — the
 * assignment surface on /teams. Only dated projects appear (a crew is assigned to
 * an install *day*); most imminent first.
 */
export async function listAssignableProjects(): Promise<AssignableProject[]> {
  const rows = await prisma.project.findMany({
    where: {
      installDate: { not: null },
      status: { in: [...ASSIGNABLE_PROJECT_STATUSES] },
    },
    orderBy: { installDate: 'asc' },
    include: {
      client: { select: { name: true } },
      installationAddress: { select: { label: true, line1: true, city: true } },
      assignment: { include: { team: { select: { id: true, name: true } } } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    clientName: p.client.name,
    addressLine: addressLineOf(p.installationAddress),
    installDate: p.installDate!,
    status: p.status as ProjectStatusValue,
    assignedTeamId: p.assignment?.teamId ?? null,
    assignedTeamName: p.assignment?.team.name ?? null,
  }));
}

/* --------------------------------------------------------------- installers */

export function createInstaller(name: string, actorId?: string | null) {
  const trimmed = name.trim();
  if (!trimmed) throw new TeamsError('Installer name is required.');
  return prisma.$transaction(async (tx) => {
    const installer = await tx.installer.create({ data: { name: trimmed } });
    await recordActivity(tx, {
      actorId,
      action: 'installer.create',
      entityType: 'Installer',
      entityId: installer.id,
    });
    return installer;
  });
}

export function deleteInstaller(id: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    await tx.installer.delete({ where: { id } });
    await recordActivity(tx, {
      actorId,
      action: 'installer.delete',
      entityType: 'Installer',
      entityId: id,
    });
  });
}

/* -------------------------------------------------------------------- teams */

export function createTeam(name: string, actorId?: string | null) {
  const trimmed = name.trim();
  if (!trimmed) throw new TeamsError('Team name is required.');
  return prisma.$transaction(async (tx) => {
    const team = await tx.team.create({ data: { name: trimmed } });
    await recordActivity(tx, {
      actorId,
      action: 'team.create',
      entityType: 'Team',
      entityId: team.id,
    });
    return team;
  });
}

export function renameTeam(id: string, name: string, actorId?: string | null) {
  const trimmed = name.trim();
  if (!trimmed) throw new TeamsError('Team name is required.');
  return prisma.$transaction(async (tx) => {
    const team = await tx.team.update({ where: { id }, data: { name: trimmed } });
    await recordActivity(tx, {
      actorId,
      action: 'team.rename',
      entityType: 'Team',
      entityId: id,
      detail: { name: trimmed },
    });
    return team;
  });
}

/**
 * Replace a team's membership set with `installerIds` (FR-23). Diffed so the
 * activity log records exactly what changed. Deduped; unknown ids surface as a
 * foreign-key error rather than silently dropping.
 */
export function setTeamMembers(
  teamId: string,
  installerIds: string[],
  actorId?: string | null,
) {
  const want = [...new Set(installerIds)];
  return prisma.$transaction(async (tx) => {
    const existing = await tx.teamMember.findMany({
      where: { teamId },
      select: { installerId: true },
    });
    const have = new Set(existing.map((m) => m.installerId));
    const wantSet = new Set(want);
    const toAdd = want.filter((id) => !have.has(id));
    const toRemove = [...have].filter((id) => !wantSet.has(id));

    if (toRemove.length > 0) {
      await tx.teamMember.deleteMany({
        where: { teamId, installerId: { in: toRemove } },
      });
    }
    if (toAdd.length > 0) {
      await tx.teamMember.createMany({
        data: toAdd.map((installerId) => ({ teamId, installerId })),
      });
    }
    await recordActivity(tx, {
      actorId,
      action: 'team.members.set',
      entityType: 'Team',
      entityId: teamId,
      detail: { added: toAdd, removed: toRemove },
    });
  });
}

/**
 * Delete a team (FR-23). Blocked while it has a future, non-terminal assignment;
 * those must be reassigned/cleared first. Otherwise the team and its (historical)
 * assignment + membership rows cascade away.
 */
export function deleteTeam(id: string, actorId?: string | null) {
  const today = todayUtc();
  return prisma.$transaction(async (tx) => {
    const future = await tx.projectAssignment.count({
      where: {
        teamId: id,
        project: {
          installDate: { gte: today },
          status: { notIn: ['Cancelled', 'Completed'] },
        },
      },
    });
    if (future > 0) {
      throw new TeamsError(
        `This team has ${future} upcoming assignment${future === 1 ? '' : 's'}. Reassign or clear them before deleting.`,
      );
    }
    await tx.team.delete({ where: { id } });
    await recordActivity(tx, {
      actorId,
      action: 'team.delete',
      entityType: 'Team',
      entityId: id,
    });
  });
}

/* --------------------------------------------------------------- assignment */

/**
 * Assign `teamId` to `projectId`'s install day (FR-23). Serialized against
 * concurrent assignments that share any installer by row-locking the team's
 * installer rows (ordered, to avoid deadlock) before the conflict check. Rejects
 * an unscheduled/terminal project, an empty team, and any installer already booked
 * on that UTC day in another (non-cancelled) project.
 */
export function assignTeamToProject(
  projectId: string,
  teamId: string,
  actorId?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { installDate: true, status: true },
    });
    if (!project) throw new TeamsError('Project not found.');
    if (!project.installDate) {
      throw new TeamsError('Schedule the project on a date before assigning a crew.');
    }
    const status = project.status as ProjectStatusValue;
    if (!ASSIGNABLE_PROJECT_STATUSES.has(status)) {
      throw new TeamsError(
        'Only projects that are Installation Planned or In Progress can be assigned a crew.',
      );
    }

    const members = await tx.teamMember.findMany({
      where: { teamId },
      select: { installerId: true, installer: { select: { name: true } } },
    });
    if (members.length === 0) {
      throw new TeamsError('This team has no installers and cannot be assigned.');
    }
    const installerIds = members.map((m) => m.installerId);

    // Serialize any concurrent assignment sharing an installer on this row lock.
    const ordered = [...installerIds].sort();
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Installer" WHERE id IN (${ordered.map((_, i) => `$${i + 1}`).join(',')}) ORDER BY id FOR UPDATE`,
      ...ordered,
    );

    const dayStart = utcDay(project.installDate);
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);

    const clashes = await tx.projectAssignment.findMany({
      where: {
        projectId: { not: projectId },
        project: { installDate: { gte: dayStart, lt: dayEnd }, status: { not: 'Cancelled' } },
        team: { members: { some: { installerId: { in: installerIds } } } },
      },
      select: {
        team: {
          select: {
            members: {
              where: { installerId: { in: installerIds } },
              select: { installer: { select: { name: true } } },
            },
          },
        },
      },
    });
    if (clashes.length > 0) {
      const names = [
        ...new Set(clashes.flatMap((c) => c.team.members.map((m) => m.installer.name))),
      ];
      throw new TeamsError(
        `Already booked that day: ${names.join(', ')}. Pick another crew or reschedule.`,
      );
    }

    const assignment = await tx.projectAssignment.upsert({
      where: { projectId },
      create: { projectId, teamId },
      update: { teamId },
    });
    await recordActivity(tx, {
      actorId,
      action: 'project.assignCrew',
      entityType: 'Project',
      entityId: projectId,
      detail: { teamId },
    });
    return assignment;
  });
}

/** Clear a project's crew assignment (FR-23). No-op when none is set. */
export function unassignProject(projectId: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const deleted = await tx.projectAssignment.deleteMany({ where: { projectId } });
    if (deleted.count > 0) {
      await recordActivity(tx, {
        actorId,
        action: 'project.unassignCrew',
        entityType: 'Project',
        entityId: projectId,
      });
    }
  });
}
