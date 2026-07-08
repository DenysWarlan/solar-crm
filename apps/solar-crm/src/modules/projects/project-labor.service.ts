/**
 * Project labor/work lines (project cost tracking). A project's labor is a set
 * of free-text lines — a work description, a whole-unit quantity, and a unit
 * price captured at add-time — summed into a labor total. Unlike equipment,
 * labor has no catalog and no inventory reservation. Only `src/modules/*`
 * touches Prisma (AD-2).
 *
 * Lines are editable while the project is not terminal (Completed/Cancelled);
 * the gate is enforced here against the freshly-read status.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { recordActivity } from '@/modules/activity/activity.service';
import { isTerminal } from './project-workflow.service';
import type { ProjectStatusValue } from './project.service';

/** True while a project's labor lines may still be edited (any non-terminal status). */
export function canEditLaborLines(status: ProjectStatusValue): boolean {
  return !isTerminal(status);
}

export interface ProjectLaborLine {
  id: string;
  description: string;
  /** Unit price captured at add-time, formatted to 2 decimals. */
  unitPrice: string;
  quantity: number;
  /** quantity × unit price, formatted to 2 decimals. */
  lineTotal: string;
}

export interface ProjectLaborSummary {
  lines: ProjectLaborLine[];
  /** Sum of all line totals, formatted to 2 decimals. */
  totalCost: string;
}

/** A project's labor lines plus the running total. */
export async function getProjectLabor(projectId: string): Promise<ProjectLaborSummary> {
  const lines = await prisma.projectLabor.findMany({
    where: { projectId },
    orderBy: { createdAt: 'asc' },
  });

  let total = new Prisma.Decimal(0);
  const rows: ProjectLaborLine[] = lines.map((l) => {
    const lineTotal = l.unitPrice.mul(l.quantity);
    total = total.add(lineTotal);
    return {
      id: l.id,
      description: l.description,
      unitPrice: l.unitPrice.toFixed(2),
      quantity: l.quantity,
      lineTotal: lineTotal.toFixed(2),
    };
  });

  return { lines: rows, totalCost: total.toFixed(2) };
}

export class ProjectLaborError extends Error {}

/**
 * Add a labor line to a project. Rejects when the project is missing or
 * terminal, and re-checks the quantity is a whole number > 0. The add is
 * logged (AD-9).
 */
export function addProjectLabor(
  projectId: string,
  description: string,
  quantity: number,
  unitPrice: string,
  actorId?: string | null,
) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ProjectLaborError('Quantity must be a whole number greater than 0.');
  }
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true },
    });
    if (!project) throw new ProjectLaborError('Project not found.');
    if (!canEditLaborLines(project.status as ProjectStatusValue)) {
      throw new ProjectLaborError('Labor cannot be changed on a completed or cancelled project.');
    }

    const line = await tx.projectLabor.create({
      data: {
        projectId,
        description,
        quantity,
        unitPrice: new Prisma.Decimal(unitPrice),
      },
    });
    await recordActivity(tx, {
      actorId,
      action: 'project.labor_add',
      entityType: 'Project',
      entityId: projectId,
      detail: { description, quantity, unitPrice: line.unitPrice.toFixed(2) },
    });
    return line;
  });
}

/** Marker prefix identifying the auto-calculated labor line (one per project). */
export const CALCULATED_LABOR_PREFIX = 'Installation work — ';

/**
 * Labor calculator: total = price per kW × project capacity. Replaces any
 * previous calculated line (identified by {@link CALCULATED_LABOR_PREFIX}) so
 * recalculating never duplicates. Manually added lines are untouched. The
 * price per kW defaults to the Settings value in the UI but the value passed
 * here is whatever the user confirmed for this project (per-project override).
 */
export function calculateProjectLabor(
  projectId: string,
  pricePerKw: string,
  actorId?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true, capacityKw: true },
    });
    if (!project) throw new ProjectLaborError('Project not found.');
    if (!canEditLaborLines(project.status as ProjectStatusValue)) {
      throw new ProjectLaborError('Labor cannot be changed on a completed or cancelled project.');
    }

    const price = new Prisma.Decimal(pricePerKw);
    const total = price.mul(project.capacityKw);
    const description = `${CALCULATED_LABOR_PREFIX}${project.capacityKw.toFixed(2)} kW × ${price.toFixed(2)}/kW`;

    await tx.projectLabor.deleteMany({
      where: { projectId, description: { startsWith: CALCULATED_LABOR_PREFIX } },
    });
    const line = await tx.projectLabor.create({
      data: { projectId, description, quantity: 1, unitPrice: total },
    });
    await recordActivity(tx, {
      actorId,
      action: 'project.labor_calculate',
      entityType: 'Project',
      entityId: projectId,
      detail: {
        pricePerKw: price.toFixed(2),
        capacityKw: project.capacityKw.toFixed(2),
        total: total.toFixed(2),
      },
    });
    return line;
  });
}

/**
 * Remove a labor line. Allowed only while the project is not terminal; the
 * removal is logged (AD-9). A no-op returns quietly if the line is already gone.
 */
export function removeProjectLabor(lineId: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const line = await tx.projectLabor.findUnique({
      where: { id: lineId },
      select: { projectId: true, description: true, project: { select: { status: true } } },
    });
    if (!line) return { removed: false };
    if (!canEditLaborLines(line.project.status as ProjectStatusValue)) {
      throw new ProjectLaborError('Labor cannot be changed on a completed or cancelled project.');
    }

    await tx.projectLabor.delete({ where: { id: lineId } });
    await recordActivity(tx, {
      actorId,
      action: 'project.labor_remove',
      entityType: 'Project',
      entityId: line.projectId,
      detail: { description: line.description },
    });
    return { removed: true };
  });
}
