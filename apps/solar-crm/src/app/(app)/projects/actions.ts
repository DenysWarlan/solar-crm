'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { projectCreateSchema, type ProjectCreateInput } from '@/lib/schemas';
import {
  createProject,
  getClientActiveAddresses,
  ProjectValidationError,
  type AddressOption,
  type ProjectStatusValue,
} from '@/modules/projects/project.service';
import {
  transitionProject,
  WorkflowError,
  WorkflowShortfallError,
} from '@/modules/projects/project-workflow.service';
import {
  addProjectEquipment,
  removeProjectEquipment,
  upsertProjectEquipmentQuantity,
  ProjectEquipmentError,
} from '@/modules/projects/project-equipment.service';
import {
  addProjectLabor,
  removeProjectLabor,
  calculateProjectLabor,
  ProjectLaborError,
} from '@/modules/projects/project-labor.service';
import {
  reserveMissingStock,
  setInstallStep,
  ProjectProcurementError,
} from '@/modules/projects/project-procurement.service';
import { projectEquipmentLineSchema, projectLaborLineSchema, moneySchema } from '@/lib/schemas';

export interface ProjectActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  projectId?: string;
  /** True when a status move was blocked by insufficient stock (link to Purchases). */
  shortfall?: boolean;
}

function flattenFieldErrors(
  parsed: ReturnType<typeof projectCreateSchema.safeParse>,
): Record<string, string> {
  if (parsed.success) return {};
  const out: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/**
 * Create a project (FR-10). RBAC gate (AD-5) then server-side re-validation
 * (AD-6); the service re-checks the address still belongs to the client and is
 * active, surfacing a clear message otherwise.
 */
export async function createProjectAction(
  input: ProjectCreateInput,
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = projectCreateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: flattenFieldErrors(parsed),
    };
  }

  try {
    const project = await createProject(parsed.data, actor.id);
    revalidatePath('/projects');
    return { ok: true, projectId: project.id };
  } catch (err) {
    if (err instanceof ProjectValidationError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Active addresses for a client, used to populate the address picker (FR-10). */
export async function getClientAddressesAction(clientId: string): Promise<AddressOption[]> {
  try {
    await requireRole('projects', 'create');
  } catch (err) {
    if (err instanceof AuthorizationError) return [];
    throw err;
  }
  return getClientActiveAddresses(clientId);
}

/**
 * Advance a project's status via the guarded stepper (FR-9, AD-4). RBAC gate
 * then the ProjectWorkflowService, which re-validates legality and logs the
 * change in one transaction. Illegal/inventory-linked moves return a message.
 */
export async function transitionProjectAction(
  projectId: string,
  to: ProjectStatusValue,
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await transitionProject(projectId, to, actor.id);
    revalidatePath('/projects');
    revalidatePath(`/projects/${projectId}`);
    revalidatePath('/inventory');
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof WorkflowShortfallError) {
      return { ok: false, error: err.message, shortfall: true };
    }
    if (err instanceof WorkflowError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Add an equipment line to a project (FR-8, AD-8). RBAC gate (projects:update)
 * then Zod re-validation (qty int > 0), then the service snapshots the catalog
 * price at add-time. Duplicate/archived/locked-status rejections surface as a
 * message.
 */
export async function addProjectEquipmentAction(
  projectId: string,
  input: { equipmentId: string; quantity: string | number },
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = projectEquipmentLineSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: 'Please fix the highlighted field.', fieldErrors };
  }

  try {
    await addProjectEquipment(projectId, parsed.data.equipmentId, parsed.data.quantity, actor.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof ProjectEquipmentError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Apply the clamp calculator's result: upsert the end-clamp and mid-clamp
 * equipment lines with the calculated quantities. Recalculating updates the
 * existing lines rather than duplicating them. When the same model is chosen
 * for both roles, the quantities are combined onto one line.
 */
export async function applyClampCalculationAction(
  projectId: string,
  input: { endEquipmentId: string; endQuantity: number; midEquipmentId: string; midQuantity: number },
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const { endEquipmentId, midEquipmentId } = input;
  const endQuantity = Number(input.endQuantity);
  const midQuantity = Number(input.midQuantity);
  if (!endEquipmentId || !midEquipmentId) {
    return { ok: false, error: 'Select equipment models for both clamp types.' };
  }
  if (
    !Number.isInteger(endQuantity) || endQuantity <= 0 ||
    !Number.isInteger(midQuantity) || midQuantity < 0
  ) {
    return { ok: false, error: 'Calculated quantities are invalid.' };
  }

  try {
    if (endEquipmentId === midEquipmentId) {
      await upsertProjectEquipmentQuantity(projectId, endEquipmentId, endQuantity + midQuantity, actor.id);
    } else {
      await upsertProjectEquipmentQuantity(projectId, endEquipmentId, endQuantity, actor.id);
      if (midQuantity > 0) {
        await upsertProjectEquipmentQuantity(projectId, midEquipmentId, midQuantity, actor.id);
      }
    }
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof ProjectEquipmentError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Remove an equipment line from a project (FR-8). RBAC gate then the service. */
export async function removeProjectEquipmentAction(
  projectId: string,
  lineId: string,
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await removeProjectEquipment(lineId, actor.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof ProjectEquipmentError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Add a labor line to a project (project cost tracking). RBAC gate
 * (projects:update) then Zod re-validation (description, qty int > 0, price),
 * then the service. Terminal-project rejections surface as a message.
 */
export async function addProjectLaborAction(
  projectId: string,
  input: { description: string; quantity: string | number; unitPrice: string },
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = projectLaborLineSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: 'Please fix the highlighted fields.', fieldErrors };
  }

  try {
    await addProjectLabor(
      projectId,
      parsed.data.description,
      parsed.data.quantity,
      parsed.data.unitPrice,
      actor.id,
    );
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof ProjectLaborError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Labor calculator: replace the project's calculated labor line with
 * price-per-kW × capacity (FR: labor calculator). RBAC gate (projects:update),
 * money validation on the price, then the service.
 */
export async function calculateProjectLaborAction(
  projectId: string,
  input: { pricePerKw: string },
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  const parsed = moneySchema.safeParse(input.pricePerKw);
  if (!parsed.success) {
    return {
      ok: false,
      error: 'Please fix the highlighted fields.',
      fieldErrors: { pricePerKw: parsed.error.issues[0]?.message ?? 'Enter a valid amount' },
    };
  }

  try {
    await calculateProjectLabor(projectId, parsed.data, actor.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof ProjectLaborError) return { ok: false, error: err.message };
    throw err;
  }
}

/**
 * Reserve available warehouse stock against the project's missing quantities
 * (procurement top-up). RBAC gate then the service; returns how many units were
 * newly reserved via the error-free path.
 */
export async function reserveProjectStockAction(
  projectId: string,
): Promise<ProjectActionResult & { reserved?: number }> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    const reserved = await reserveMissingStock(projectId, actor.id);
    revalidatePath(`/projects/${projectId}`);
    revalidatePath('/inventory');
    return { ok: true, projectId, reserved };
  } catch (err) {
    if (err instanceof ProjectProcurementError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Toggle an installation-checklist step. RBAC gate then the service. */
export async function toggleInstallStepAction(
  projectId: string,
  stepKey: string,
  done: boolean,
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await setInstallStep(projectId, stepKey, Boolean(done), actor.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof ProjectProcurementError) return { ok: false, error: err.message };
    throw err;
  }
}

/** Remove a labor line from a project. RBAC gate then the service. */
export async function removeProjectLaborAction(
  projectId: string,
  lineId: string,
): Promise<ProjectActionResult> {
  let actor;
  try {
    actor = await requireRole('projects', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await removeProjectLabor(lineId, actor.id);
    revalidatePath(`/projects/${projectId}`);
    return { ok: true, projectId };
  } catch (err) {
    if (err instanceof ProjectLaborError) return { ok: false, error: err.message };
    throw err;
  }
}
