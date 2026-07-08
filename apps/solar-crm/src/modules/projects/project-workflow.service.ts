/**
 * ProjectWorkflowService — the *sole* mutator of Project.status (FR-9, AD-4).
 *
 * The eight governed statuses form a linear pipeline (NewLead … Completed) plus
 * the off-pipeline terminal `Cancelled`. Legal moves are:
 *   • forward one step along the pipeline;
 *   • a single backward step, allowed only *before* Contract Signed;
 *   • cancel, from any non-terminal status.
 * Terminal states (Completed/Cancelled) expose no transition — correcting them
 * is an Admin stock-adjustment path, not a stepper move.
 *
 * Three transitions carry inventory side-effects (reserve on Contract Signed,
 * consume on Completed, release on Cancelled). Those land in Story 2.5; this
 * story implements only the pure status moves and refuses the inventory-linked
 * ones with a clear message so no half-applied reservation can occur. Every
 * applied transition writes an ActivityLog row in the same transaction (AD-9),
 * and legality is re-checked against the freshly-read row inside that
 * transaction so concurrent steppers can't double-apply (FR-9).
 */
import { prisma } from '@/lib/db';
import { recordActivity } from '@/modules/activity/activity.service';
import {
  reserveUpToTx,
  consumeTx,
  releaseTx,
  InventoryError,
  InventoryShortfallError,
} from '@/modules/inventory/inventory.service';
import { PROJECT_STATUSES, type ProjectStatusValue } from './project.service';

/** Linear pipeline order (Cancelled is terminal and off-pipeline). */
export const PIPELINE: ProjectStatusValue[] = [
  'NewLead',
  'Contacted',
  'OfferSent',
  'ContractSigned',
  'InstallationPlanned',
  'InProgress',
  'Completed',
];

const CONTRACT_INDEX = PIPELINE.indexOf('ContractSigned');

/** Transitions *into* these statuses carry inventory effects (Story 2.5). */
export const INVENTORY_TARGETS = new Set<ProjectStatusValue>([
  'ContractSigned',
  'Completed',
  'Cancelled',
]);

export function isTerminal(status: ProjectStatusValue): boolean {
  return status === 'Completed' || status === 'Cancelled';
}

export type TransitionDirection = 'forward' | 'backward' | 'cancel';

export interface TransitionOption {
  to: ProjectStatusValue;
  direction: TransitionDirection;
  /** True when applying it requires inventory effects (not yet available). */
  requiresInventory: boolean;
}

/**
 * All legal transitions from `status`. Terminal states return []. The
 * `requiresInventory` flag lets the UI hide inventory-linked moves until 2.5.
 */
export function availableTransitions(status: ProjectStatusValue): TransitionOption[] {
  if (isTerminal(status)) return [];

  const index = PIPELINE.indexOf(status);
  const options: TransitionOption[] = [];

  // Forward one step along the pipeline.
  if (index >= 0 && index < PIPELINE.length - 1) {
    const to = PIPELINE[index + 1];
    options.push({ to, direction: 'forward', requiresInventory: INVENTORY_TARGETS.has(to) });
  }

  // A single backward step, only before Contract Signed.
  if (index > 0 && index <= CONTRACT_INDEX - 1) {
    const to = PIPELINE[index - 1];
    options.push({ to, direction: 'backward', requiresInventory: INVENTORY_TARGETS.has(to) });
  }

  // Cancel from any non-terminal status.
  options.push({ to: 'Cancelled', direction: 'cancel', requiresInventory: true });

  return options;
}

/** Non-inventory transitions actionable in this story (Story 2.4). */
export function nonInventoryTransitions(status: ProjectStatusValue): TransitionOption[] {
  return availableTransitions(status).filter((t) => !t.requiresInventory);
}

export class WorkflowError extends Error {}

/**
 * A transition blocked because a line's reserved stock is insufficient to
 * complete the project (FR-9, AD-3). Carries the shortfall so the UI can point
 * the user to the project's Installation tab / Purchases. No partial consume is
 * committed — the whole transaction rolls back.
 */
export class WorkflowShortfallError extends WorkflowError {
  constructor(
    readonly requested: number,
    readonly available: number,
  ) {
    super(
      `Not all stock is reserved for this project (needed ${requested}, reserved ${available}). Purchase and reserve the missing items, then try again.`,
    );
    this.name = 'WorkflowShortfallError';
  }
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * All Active reservations belonging to an equipment line. The initial reserve
 * uses the line id itself; procurement top-ups use `${lineId}#n` — a startsWith
 * match gathers both.
 */
async function activeLineReservations(tx: Tx, lineId: string) {
  return tx.inventoryReservation.findMany({
    where: { id: { startsWith: lineId }, status: 'Active' },
    select: { id: true, quantity: true },
  });
}

/**
 * Apply the inventory side-effect of a status transition inside the workflow
 * transaction (FR-9, AD-3, AD-4).
 *
 *  • Contract Signed reserves *what's available* per line (partial, never
 *    blocks) — the remainder shows up on the project's procurement shopping
 *    list and is topped up as purchases arrive (reservation ids `lineId#n`).
 *  • Completed requires every line to be fully reserved, then consumes all its
 *    reservations; a shortfall rolls the transition back.
 *  • Cancelled releases every active reservation of every line.
 *
 * Operations are idempotent by reservation id and serialize on the per-item row
 * lock. A project with no lines is a clean no-op.
 */
async function applyInventoryEffect(
  tx: Tx,
  projectId: string,
  to: ProjectStatusValue,
  actorId?: string | null,
): Promise<void> {
  const lines = await tx.projectEquipment.findMany({
    where: { projectId },
    select: {
      id: true,
      quantity: true,
      equipment: { select: { inventoryItem: { select: { id: true } } } },
    },
  });

  for (const line of lines) {
    if (to === 'ContractSigned') {
      const inventoryItemId = line.equipment.inventoryItem?.id;
      if (!inventoryItemId) {
        throw new WorkflowError('An assigned equipment model has no inventory record.');
      }
      await reserveUpToTx(tx, inventoryItemId, line.id, line.quantity, actorId);
    } else if (to === 'Completed') {
      const reservations = await activeLineReservations(tx, line.id);
      const reserved = reservations.reduce((sum, r) => sum + r.quantity, 0);
      if (reserved < line.quantity) {
        throw new WorkflowShortfallError(line.quantity, reserved);
      }
      for (const r of reservations) {
        await consumeTx(tx, r.id, actorId);
      }
    } else if (to === 'Cancelled') {
      const reservations = await activeLineReservations(tx, line.id);
      for (const r of reservations) {
        await releaseTx(tx, r.id, actorId);
      }
    }
  }
}

/**
 * Apply a status transition (FR-9, AD-4). Locks the project row so concurrent
 * steppers serialize, validates legality against the freshly-read status, then
 * — for the three inventory-linked targets (Contract Signed → reserve,
 * Completed → consume, Cancelled → release) — applies the stock effect for every
 * equipment line in the *same* transaction as the status change and activity log
 * (AD-3). A shortfall rolls everything back. Returns the new status.
 */
export function transitionProject(
  projectId: string,
  to: ProjectStatusValue,
  actorId?: string | null,
): Promise<ProjectStatusValue> {
  if (!(PROJECT_STATUSES as readonly string[]).includes(to)) {
    throw new WorkflowError('Unknown target status.');
  }
  return prisma.$transaction(async (tx) => {
    // Serialize concurrent transitions on the same project so a second request
    // re-reads the committed status rather than double-applying.
    await tx.$queryRaw`SELECT id FROM "Project" WHERE id = ${projectId} FOR UPDATE`;

    const project = await tx.project.findUnique({
      where: { id: projectId },
      select: { status: true },
    });
    if (!project) throw new WorkflowError('Project not found.');

    const from = project.status as ProjectStatusValue;
    const option = availableTransitions(from).find((t) => t.to === to);
    if (!option) {
      throw new WorkflowError(
        `Cannot move from ${from} to ${to}. Only a valid next step or a single backward step (before Contract Signed) is allowed.`,
      );
    }

    if (option.requiresInventory) {
      try {
        await applyInventoryEffect(tx, projectId, to, actorId);
      } catch (err) {
        if (err instanceof InventoryShortfallError) {
          throw new WorkflowShortfallError(err.requested, err.available);
        }
        if (err instanceof InventoryError) {
          throw new WorkflowError(err.message);
        }
        throw err;
      }
    }

    await tx.project.update({ where: { id: projectId }, data: { status: to } });
    await recordActivity(tx, {
      actorId,
      action: 'project.status_change',
      entityType: 'Project',
      entityId: projectId,
      detail: { from, to, direction: option.direction },
    });
    return to;
  });
}
