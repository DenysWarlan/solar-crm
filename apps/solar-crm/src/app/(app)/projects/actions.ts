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
  ProjectEquipmentError,
} from '@/modules/projects/project-equipment.service';
import {
  addProjectLabor,
  removeProjectLabor,
  ProjectLaborError,
} from '@/modules/projects/project-labor.service';
import { projectEquipmentLineSchema, projectLaborLineSchema } from '@/lib/schemas';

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
