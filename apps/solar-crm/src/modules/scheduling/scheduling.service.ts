/**
 * Scheduling domain service (FR-22, AD-2). Sets and reads a Project's single
 * timezone-aware installation day for the calendar. Only `src/modules/*` may
 * touch Prisma; the calendar UI/Server-Action layer calls these functions.
 *
 * Dates are stored at **UTC midnight** so a scheduled day never drifts across a
 * DST/UTC boundary (FR-22). A project is schedulable only from `InstallationPlanned`
 * or `InProgress` (Installation Planned "or later", excluding the terminal states);
 * the calendar shows every dated project except `Cancelled`, which drops off.
 */
import { prisma } from '@/lib/db';
import { recordActivity } from '@/modules/activity/activity.service';
import type { ProjectStatusValue } from '@/modules/projects/project.service';
import { todayUtc } from '@/lib/calendar/grid';

/** Statuses from which an install date may be set or moved (FR-22). */
export const SCHEDULABLE_STATUSES = new Set<ProjectStatusValue>(['InstallationPlanned', 'InProgress']);

export class SchedulingError extends Error {}

export interface CalendarInstall {
  id: string;
  clientName: string;
  addressLine: string;
  capacityKw: string;
  status: ProjectStatusValue;
  installDate: Date;
}

export interface SchedulableProject {
  id: string;
  clientName: string;
  addressLine: string;
  capacityKw: string;
  status: ProjectStatusValue;
}

function addressLineOf(a: { label: string | null; line1: string; city: string }): string {
  return `${a.label ? `${a.label} — ` : ''}${a.line1}, ${a.city}`;
}

/**
 * Scheduled installs whose day falls in [from, toExclusive) (FR-22). Cancelled
 * projects are excluded so a cancelled booking drops off the calendar rather than
 * lingering as a ghost. Ordered by date for stable rendering.
 */
export async function listCalendarInstalls(from: Date, toExclusive: Date): Promise<CalendarInstall[]> {
  const rows = await prisma.project.findMany({
    where: {
      status: { not: 'Cancelled' },
      installDate: { gte: from, lt: toExclusive },
    },
    orderBy: { installDate: 'asc' },
    include: {
      client: { select: { name: true } },
      installationAddress: { select: { label: true, line1: true, city: true } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    clientName: p.client.name,
    addressLine: addressLineOf(p.installationAddress),
    capacityKw: p.capacityKw.toFixed(2),
    status: p.status as ProjectStatusValue,
    installDate: p.installDate!,
  }));
}

/**
 * Schedulable projects that don't yet have a date (FR-22) — the drag source in
 * the calendar sidebar. Only `InstallationPlanned`/`InProgress` qualify.
 */
export async function listUnscheduledSchedulable(): Promise<SchedulableProject[]> {
  const rows = await prisma.project.findMany({
    where: { status: { in: [...SCHEDULABLE_STATUSES] }, installDate: null },
    orderBy: { createdAt: 'asc' },
    include: {
      client: { select: { name: true } },
      installationAddress: { select: { label: true, line1: true, city: true } },
    },
  });
  return rows.map((p) => ({
    id: p.id,
    clientName: p.client.name,
    addressLine: addressLineOf(p.installationAddress),
    capacityKw: p.capacityKw.toFixed(2),
    status: p.status as ProjectStatusValue,
  }));
}

/** Parse a YYYY-MM-DD string to a strict UTC-midnight day, or null. */
function parseDay(dateStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  // Reject non-canonical dates (e.g. 2026-02-31 rolling over).
  if (d.toISOString().slice(0, 10) !== dateStr) return null;
  return d;
}

/**
 * Schedule (or reschedule) a project's install onto a single UTC day (FR-22).
 * Rejects a malformed or past date up front, then — under a row lock so concurrent
 * edits serialize — re-reads the status and rejects a non-schedulable project.
 * The date is stored at UTC midnight and the change is logged (AD-9).
 */
export function scheduleProject(
  projectId: string,
  dateStr: string,
  actorId?: string | null,
): Promise<Date> {
  const day = parseDay(dateStr);
  if (!day) throw new SchedulingError('Choose a valid installation date.');
  if (day.getTime() < todayUtc().getTime()) {
    throw new SchedulingError('Installation date can’t be in the past.');
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${projectId} FOR UPDATE`;
    const project = await tx.project.findUnique({ where: { id: projectId }, select: { status: true, installDate: true } });
    if (!project) throw new SchedulingError('Project not found.');

    const status = project.status as ProjectStatusValue;
    if (!SCHEDULABLE_STATUSES.has(status)) {
      throw new SchedulingError(
        'Only projects that are Installation Planned or In Progress can be scheduled.',
      );
    }

    await tx.project.update({ where: { id: projectId }, data: { installDate: day } });
    await recordActivity(tx, {
      actorId,
      action: 'project.schedule',
      entityType: 'Project',
      entityId: projectId,
      detail: {
        date: dateStr,
        previous: project.installDate ? project.installDate.toISOString().slice(0, 10) : null,
      },
    });
    return day;
  });
}
