/**
 * Project-equipment lines (FR-8, AD-8). A project's assigned equipment is a set
 * of lines, each snapshotting the catalog unit price at add-time so the project
 * total is immune to later re-pricing or archiving of the model. Only
 * `src/modules/*` touches Prisma (AD-2).
 *
 * Lines are editable only *before* Contract Signed (the reservation point,
 * Story 2.5); the gate is enforced here against the freshly-read status so a
 * concurrent transition can't let a line slip in after stock is committed.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { archiveWhere } from '@/lib/db/archive';
import { categoryLabel, type EquipmentCategoryValue } from '@/lib/schemas';
import { recordActivity } from '@/modules/activity/activity.service';
import { PIPELINE } from './project-workflow.service';
import type { ProjectStatusValue } from './project.service';

const CONTRACT_INDEX = PIPELINE.indexOf('ContractSigned');

/** True while a project's equipment lines may still be edited (before Contract Signed). */
export function canEditEquipmentLines(status: ProjectStatusValue): boolean {
  const index = PIPELINE.indexOf(status);
  return index >= 0 && index < CONTRACT_INDEX;
}

export interface ProjectEquipmentLine {
  id: string;
  equipmentId: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  categoryLabel: string;
  /** Snapshot unit price at add-time, formatted to 2 decimals (AD-8). */
  unitPrice: string;
  quantity: number;
  /** quantity × snapshot unit price, formatted to 2 decimals. */
  lineTotal: string;
  /** Live Available from the model's 1:1 inventory item (0 when none). */
  available: number;
  /** True when the assigned model has since been archived. */
  archived: boolean;
  /** True when quantity exceeds live Available — a soft warning, not a block. */
  overAvailable: boolean;
}

export interface ProjectEquipmentSummary {
  lines: ProjectEquipmentLine[];
  /** Sum of all line totals, formatted to 2 decimals. */
  totalCost: string;
}

/**
 * A project's assigned-equipment lines plus the running total (FR-8). The total
 * sums the immutable snapshot prices — later catalog price edits or archiving of
 * a model never move it (AD-8).
 */
export async function getProjectEquipment(projectId: string): Promise<ProjectEquipmentSummary> {
  const lines = await prisma.projectEquipment.findMany({
    where: { projectId },
    orderBy: { createdAt: 'asc' },
    include: {
      equipment: {
        select: {
          manufacturer: true,
          model: true,
          category: true,
          archivedAt: true,
          inventoryItem: { select: { available: true } },
        },
      },
    },
  });

  let total = new Prisma.Decimal(0);
  const rows: ProjectEquipmentLine[] = lines.map((l) => {
    const lineTotal = l.unitPriceSnapshot.mul(l.quantity);
    total = total.add(lineTotal);
    const available = l.equipment.inventoryItem?.available ?? 0;
    return {
      id: l.id,
      equipmentId: l.equipmentId,
      manufacturer: l.equipment.manufacturer,
      model: l.equipment.model,
      category: l.equipment.category as EquipmentCategoryValue,
      categoryLabel: categoryLabel(l.equipment.category),
      unitPrice: l.unitPriceSnapshot.toFixed(2),
      quantity: l.quantity,
      lineTotal: lineTotal.toFixed(2),
      available,
      archived: l.equipment.archivedAt !== null,
      overAvailable: l.quantity > available,
    };
  });

  return { lines: rows, totalCost: total.toFixed(2) };
}

export interface EquipmentPickerOption {
  id: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  categoryLabel: string;
  /** Current catalog price (the value that will be snapshotted), 2 decimals. */
  price: string;
  /** Live Available, shown inline in the picker (FR-8). */
  available: number;
}

/**
 * Active (non-archived) catalog models for the add-equipment picker (FR-8,
 * AD-10). Archived models are excluded — they can't be newly assigned. Live
 * Available is included so the picker can warn before a line is added.
 */
export async function listEquipmentPickerOptions(): Promise<EquipmentPickerOption[]> {
  const records = await prisma.equipment.findMany({
    where: archiveWhere(false),
    orderBy: [{ manufacturer: 'asc' }, { model: 'asc' }],
    select: {
      id: true,
      manufacturer: true,
      model: true,
      category: true,
      price: true,
      inventoryItem: { select: { available: true } },
    },
  });
  return records.map((e) => ({
    id: e.id,
    manufacturer: e.manufacturer,
    model: e.model,
    category: e.category as EquipmentCategoryValue,
    categoryLabel: categoryLabel(e.category),
    price: e.price.toFixed(2),
    available: e.inventoryItem?.available ?? 0,
  }));
}

export class ProjectEquipmentError extends Error {}

/**
 * Add an equipment line to a project (FR-8, AD-8). Rejects when the project is
 * at/after Contract Signed (lines are then locked), when the model is missing or
 * archived, or when a line for that model already exists. The unit price is
 * snapshotted from the catalog inside the transaction and the add is logged
 * (AD-9). A quantity above Available is *not* blocked here — the UI warns and
 * the reservation (Story 2.5) enforces stock.
 */
export function addProjectEquipment(
  projectId: string,
  equipmentId: string,
  quantity: number,
  actorId?: string | null,
) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ProjectEquipmentError('Quantity must be a whole number greater than 0.');
  }
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true },
    });
    if (!project) throw new ProjectEquipmentError('Project not found.');
    if (!canEditEquipmentLines(project.status as ProjectStatusValue)) {
      throw new ProjectEquipmentError(
        'Equipment can only be changed before the project reaches Contract Signed.',
      );
    }

    const equipment = await tx.equipment.findUnique({
      where: { id: equipmentId },
      select: { price: true, archivedAt: true },
    });
    if (!equipment) throw new ProjectEquipmentError('That equipment model no longer exists.');
    if (equipment.archivedAt !== null) {
      throw new ProjectEquipmentError('That equipment model is archived and cannot be assigned.');
    }

    const existing = await tx.projectEquipment.findUnique({
      where: { projectId_equipmentId: { projectId, equipmentId } },
      select: { id: true },
    });
    if (existing) {
      throw new ProjectEquipmentError(
        'That model is already on this project. Remove the existing line to re-add it.',
      );
    }

    const line = await tx.projectEquipment.create({
      data: {
        projectId,
        equipmentId,
        quantity,
        unitPriceSnapshot: equipment.price,
      },
    });
    await recordActivity(tx, {
      actorId,
      action: 'project.equipment_add',
      entityType: 'Project',
      entityId: projectId,
      detail: { equipmentId, quantity, unitPrice: equipment.price.toFixed(2) },
    });
    return line;
  });
}

/**
 * Set (upsert) an equipment line's quantity — used by the clamp calculator so
 * recalculating updates the existing line instead of erroring on the unique
 * [projectId, equipmentId] constraint. Creating snapshots the current catalog
 * price; updating keeps the original snapshot (AD-8) and only moves quantity.
 * Same gates as `addProjectEquipment`.
 */
export function upsertProjectEquipmentQuantity(
  projectId: string,
  equipmentId: string,
  quantity: number,
  actorId?: string | null,
) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ProjectEquipmentError('Quantity must be a whole number greater than 0.');
  }
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true },
    });
    if (!project) throw new ProjectEquipmentError('Project not found.');
    if (!canEditEquipmentLines(project.status as ProjectStatusValue)) {
      throw new ProjectEquipmentError(
        'Equipment can only be changed before the project reaches Contract Signed.',
      );
    }

    const equipment = await tx.equipment.findUnique({
      where: { id: equipmentId },
      select: { price: true, archivedAt: true },
    });
    if (!equipment) throw new ProjectEquipmentError('That equipment model no longer exists.');
    if (equipment.archivedAt !== null) {
      throw new ProjectEquipmentError('That equipment model is archived and cannot be assigned.');
    }

    const line = await tx.projectEquipment.upsert({
      where: { projectId_equipmentId: { projectId, equipmentId } },
      create: { projectId, equipmentId, quantity, unitPriceSnapshot: equipment.price },
      update: { quantity },
    });
    await recordActivity(tx, {
      actorId,
      action: 'project.equipment_set_quantity',
      entityType: 'Project',
      entityId: projectId,
      detail: { equipmentId, quantity, unitPrice: line.unitPriceSnapshot.toFixed(2) },
    });
    return line;
  });
}

/**
 * Remove an equipment line (FR-8). Allowed only before Contract Signed; the
 * removal is logged (AD-9). A no-op returns quietly if the line is already gone.
 */
export function removeProjectEquipment(lineId: string, actorId?: string | null) {
  return prisma.$transaction(async (tx) => {
    const line = await tx.projectEquipment.findUnique({
      where: { id: lineId },
      select: { projectId: true, equipmentId: true, project: { select: { status: true } } },
    });
    if (!line) return { removed: false };
    if (!canEditEquipmentLines(line.project.status as ProjectStatusValue)) {
      throw new ProjectEquipmentError(
        'Equipment can only be changed before the project reaches Contract Signed.',
      );
    }

    await tx.projectEquipment.delete({ where: { id: lineId } });
    await recordActivity(tx, {
      actorId,
      action: 'project.equipment_remove',
      entityType: 'Project',
      entityId: line.projectId,
      detail: { equipmentId: line.equipmentId },
    });
    return { removed: true };
  });
}
