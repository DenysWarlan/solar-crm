'use server';

import { revalidatePath } from 'next/cache';
import { requireRole, AuthorizationError } from '@/lib/rbac';
import { scheduleProject, SchedulingError } from '@/modules/scheduling/scheduling.service';

export interface ScheduleActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Schedule (or reschedule) a project's installation onto a day range (FR-22).
 * `endDate` sets the inclusive last day ('' = single-day; omitted = preserve the
 * previous duration when dragging). RBAC-gated on `calendar:update` (AD-5). The
 * service rejects a malformed/past date, an end before the start, and a
 * non-schedulable status; on success the calendar is revalidated so the move shows.
 */
export async function scheduleProjectAction(
  projectId: string,
  date: string,
  endDate?: string,
): Promise<ScheduleActionResult> {
  let actor;
  try {
    actor = await requireRole('calendar', 'update');
  } catch (err) {
    if (err instanceof AuthorizationError) return { ok: false, error: 'Not authorized.' };
    throw err;
  }

  try {
    await scheduleProject(projectId, date, endDate, actor.id);
    revalidatePath('/calendar');
    revalidatePath('/projects');
    revalidatePath(`/projects/${projectId}`);
    return { ok: true };
  } catch (err) {
    if (err instanceof SchedulingError) return { ok: false, error: err.message };
    throw err;
  }
}
