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
  /** Last day of the range (inclusive); null = single-day install. */
  installEndDate: Date | null;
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
 * Scheduled installs whose day range intersects [from, toExclusive) (FR-22).
 * A range spans installDate..installEndDate inclusive (single-day when the end
 * is null). Cancelled projects are excluded so a cancelled booking drops off the
 * calendar rather than lingering as a ghost. Ordered by date for stable rendering.
 */
export async function listCalendarInstalls(from: Date, toExclusive: Date): Promise<CalendarInstall[]> {
  const rows = await prisma.project.findMany({
    where: {
      status: { not: 'Cancelled' },
      installDate: { not: null, lt: toExclusive },
      OR: [
        { installEndDate: { gte: from } },
        { installEndDate: null, installDate: { gte: from } },
      ],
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
    installEndDate: p.installEndDate,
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

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Schedule (or reschedule) a project's install onto a UTC day range (FR-22).
 * `endDateStr` sets the last day (inclusive; same day → single-day install).
 * When `endDateStr` is omitted the previous duration is preserved — dragging a
 * multi-day install onto a new day shifts the whole range. Rejects a malformed
 * or past start and an end before the start, then — under a row lock so
 * concurrent edits serialize — re-reads the status and rejects a non-schedulable
 * project. Days are stored at UTC midnight and the change is logged (AD-9).
 */
export function scheduleProject(
  projectId: string,
  dateStr: string,
  endDateStr?: string | null,
  actorId?: string | null,
): Promise<Date> {
  const day = parseDay(dateStr);
  if (!day) throw new SchedulingError('Choose a valid installation date.');
  if (day.getTime() < todayUtc().getTime()) {
    throw new SchedulingError('Installation date can’t be in the past.');
  }

  let end: Date | null | undefined;
  if (endDateStr != null && endDateStr !== '') {
    end = parseDay(endDateStr);
    if (!end) throw new SchedulingError('Choose a valid installation end date.');
    if (end.getTime() < day.getTime()) {
      throw new SchedulingError('The end date can’t be before the start date.');
    }
    if (end.getTime() === day.getTime()) end = null;
  } else if (endDateStr === '') {
    end = null; // Explicit single-day.
  } else {
    end = undefined; // Preserve previous duration.
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${projectId} FOR UPDATE`;
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true, installDate: true, installEndDate: true },
    });
    if (!project) throw new SchedulingError('Project not found.');

    const status = project.status as ProjectStatusValue;
    if (!SCHEDULABLE_STATUSES.has(status)) {
      throw new SchedulingError(
        'Only projects that are Installation Planned or In Progress can be scheduled.',
      );
    }

    let installEndDate: Date | null;
    if (end === undefined) {
      // Shift, preserving the previous duration (if the project had a range).
      const prevDuration =
        project.installDate && project.installEndDate
          ? project.installEndDate.getTime() - project.installDate.getTime()
          : 0;
      installEndDate = prevDuration > 0 ? new Date(day.getTime() + prevDuration) : null;
    } else {
      installEndDate = end;
    }

    await tx.project.update({
      where: { id: projectId },
      data: { installDate: day, installEndDate },
    });
    await recordActivity(tx, {
      actorId,
      action: 'project.schedule',
      entityType: 'Project',
      entityId: projectId,
      detail: {
        date: dateStr,
        endDate: installEndDate ? installEndDate.toISOString().slice(0, 10) : null,
        days: installEndDate ? Math.round((installEndDate.getTime() - day.getTime()) / DAY_MS) + 1 : 1,
        previous: project.installDate ? project.installDate.toISOString().slice(0, 10) : null,
      },
    });
    return day;
  });
}
