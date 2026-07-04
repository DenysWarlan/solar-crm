'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { scheduleProject, SchedulingError } from '@/modules/scheduling/scheduling.service';

export interface ScheduleActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Schedule (or reschedule) a project's installation onto a day (FR-22). RBAC-gated
 * on `calendar:update` (AD-5). The service rejects a malformed/past date and a
 * non-schedulable status; on success the calendar is revalidated so the move shows.
 */
export async function scheduleProjectAction(
  projectId: string,
  date: string,
): Promise<ScheduleActionResult> {
  let actor;
  try {
    actor = await requireRole('calendar', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await scheduleProject(projectId, date, actor.id);
    revalidatePath('/calendar');
    revalidatePath('/projects');
    revalidatePath(`/projects/${projectId}`);
    return { ok: true };
  } catch (err) {
    if (err instanceof SchedulingError) return { ok: false, error: err.message };
    throw err;
  }
}
