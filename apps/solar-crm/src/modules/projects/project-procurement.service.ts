/**
 * Project procurement & installation checklist. After Contract Signed a project
 * may be only partially reserved (stock still on order) — this service exposes
 * the shopping list (required − reserved per equipment line), tops reservations
 * up as purchases arrive, and tracks the installation-step checklist stored on
 * the Project (`installSteps`). Only `src/modules/*` touches Prisma (AD-2).
 */
import { prisma } from '@/lib/db';
import { categoryLabel } from '@/lib/schemas';
import { recordActivity } from '@/modules/activity/activity.service';
import { reserveUpToTx } from '@/modules/inventory/inventory.service';
import { PIPELINE, isTerminal } from './project-workflow.service';
import type { ProjectStatusValue } from './project.service';

const CONTRACT_INDEX = PIPELINE.indexOf('ContractSigned');

/** True from Contract Signed until the project is terminal — the procurement window. */
export function isProcurementActive(status: ProjectStatusValue): boolean {
  const index = PIPELINE.indexOf(status);
  return index >= CONTRACT_INDEX && !isTerminal(status);
}

/* ── Installation checklist ─────────────────────────────────────────────────── */

export interface InstallStep {
  key: string;
  label: string;
}

/** Ordered installation-stage checklist; completed keys live on Project.installSteps. */
export const INSTALL_STEPS: InstallStep[] = [
  { key: 'mounts', label: 'Mounting system installed' },
  { key: 'panels', label: 'Panels installed' },
  { key: 'panelBoard', label: 'Panel board installed' },
  { key: 'inverter', label: 'Inverter installed' },
  { key: 'batteries', label: 'Batteries installed' },
  { key: 'inverterConfig', label: 'Inverter configured' },
  { key: 'handover', label: 'Project handed over' },
];

const STEP_KEYS = new Set(INSTALL_STEPS.map((s) => s.key));

export class ProjectProcurementError extends Error {}

/**
 * Mark an installation step done / not done. Allowed from Contract Signed until
 * the project is terminal; logged (AD-9).
 */
export function setInstallStep(
  projectId: string,
  stepKey: string,
  done: boolean,
  actorId?: string | null,
) {
  if (!STEP_KEYS.has(stepKey)) {
    throw new ProjectProcurementError('Unknown installation step.');
  }
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true, installSteps: true },
    });
    if (!project) throw new ProjectProcurementError('Project not found.');
    if (!isProcurementActive(project.status as ProjectStatusValue)) {
      throw new ProjectProcurementError(
        'The installation checklist is editable from Contract Signed until the project is completed or cancelled.',
      );
    }

    const current = new Set(project.installSteps);
    if (done) current.add(stepKey);
    else current.delete(stepKey);
    // Persist in canonical checklist order.
    const installSteps = INSTALL_STEPS.map((s) => s.key).filter((k) => current.has(k));

    await tx.project.update({ where: { id: projectId }, data: { installSteps } });
    await recordActivity(tx, {
      actorId,
      action: 'project.install_step',
      entityType: 'Project',
      entityId: projectId,
      detail: { step: stepKey, done },
    });
    return installSteps;
  });
}

/* ── Procurement (shopping list) ────────────────────────────────────────────── */

export interface ProcurementLine {
  lineId: string;
  equipmentId: string;
  manufacturer: string;
  model: string;
  categoryLabel: string;
  /** Quantity the project needs (the equipment line quantity). */
  required: number;
  /** Sum of this line's Active reservations. */
  reserved: number;
  /** required − reserved (0 when fully covered). */
  missing: number;
  /** Live warehouse Available for the model right now. */
  available: number;
}

export interface ProcurementSummary {
  lines: ProcurementLine[];
  /** True when every line is fully reserved (project can be completed). */
  ready: boolean;
  /** Sum of missing quantities across all lines. */
  totalMissing: number;
  /** Missing units that could be reserved from current warehouse stock. */
  reservableNow: number;
}

/**
 * The project's shopping list: per equipment line, required vs reserved vs
 * missing, plus live Available so the UI can offer "Reserve available stock".
 */
export async function getProjectProcurement(projectId: string): Promise<ProcurementSummary> {
  const lines = await prisma.projectEquipment.findMany({
    where: { projectId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      equipmentId: true,
      quantity: true,
      equipment: {
        select: {
          manufacturer: true,
          model: true,
          category: true,
          inventoryItem: { select: { available: true } },
        },
      },
    },
  });

  const rows: ProcurementLine[] = [];
  for (const line of lines) {
    const reservations = await prisma.inventoryReservation.findMany({
      where: { id: { startsWith: line.id }, status: 'Active' },
      select: { quantity: true },
    });
    const reserved = reservations.reduce((sum, r) => sum + r.quantity, 0);
    rows.push({
      lineId: line.id,
      equipmentId: line.equipmentId,
      manufacturer: line.equipment.manufacturer,
      model: line.equipment.model,
      categoryLabel: categoryLabel(line.equipment.category),
      required: line.quantity,
      reserved,
      missing: Math.max(0, line.quantity - reserved),
      available: line.equipment.inventoryItem?.available ?? 0,
    });
  }

  const totalMissing = rows.reduce((sum, r) => sum + r.missing, 0);
  const reservableNow = rows.reduce((sum, r) => sum + Math.min(r.missing, r.available), 0);
  return { lines: rows, ready: totalMissing === 0, totalMissing, reservableNow };
}

/**
 * Top up reservations from current warehouse stock: for every line with a
 * shortfall, reserve min(missing, available) under a new suffixed reservation id
 * (`${lineId}#n` — ids are never reused after release, so each top-up gets a
 * fresh one). Returns the number of units newly reserved.
 */
export function reserveMissingStock(projectId: string, actorId?: string | null): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true },
    });
    if (!project) throw new ProjectProcurementError('Project not found.');
    if (!isProcurementActive(project.status as ProjectStatusValue)) {
      throw new ProjectProcurementError(
        'Stock can be reserved from Contract Signed until the project is completed or cancelled.',
      );
    }

    const lines = await tx.projectEquipment.findMany({
      where: { projectId },
      select: {
        id: true,
        quantity: true,
        equipment: { select: { inventoryItem: { select: { id: true } } } },
      },
    });

    let reservedNow = 0;
    for (const line of lines) {
      const inventoryItemId = line.equipment.inventoryItem?.id;
      if (!inventoryItemId) continue;

      const reservations = await tx.inventoryReservation.findMany({
        where: { id: { startsWith: line.id } },
        select: { id: true, quantity: true, status: true },
      });
      const reserved = reservations
        .filter((r) => r.status === 'Active')
        .reduce((sum, r) => sum + r.quantity, 0);
      const missing = line.quantity - reserved;
      if (missing <= 0) continue;

      // Fresh suffix: ids are permanent ledger keys, so pick one past every
      // existing suffix for this line (the bare line id counts as #0).
      const maxSuffix = reservations.reduce((max, r) => {
        const hash = r.id.indexOf('#');
        const n = hash === -1 ? 0 : Number(r.id.slice(hash + 1)) || 0;
        return Math.max(max, n);
      }, reservations.some((r) => r.id === line.id) ? 0 : -1);
      const reservationId = maxSuffix === -1 ? line.id : `${line.id}#${maxSuffix + 1}`;

      const result = await reserveUpToTx(tx, inventoryItemId, reservationId, missing, actorId);
      reservedNow += result.applied ? result.reservedQuantity : 0;
    }

    if (reservedNow > 0) {
      await recordActivity(tx, {
        actorId,
        action: 'project.stock_reserved',
        entityType: 'Project',
        entityId: projectId,
        detail: { quantity: reservedNow },
      });
    }
    return reservedNow;
  });
}
