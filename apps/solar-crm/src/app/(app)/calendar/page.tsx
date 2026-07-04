import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireRole, AuthorizationError, can } from '@/lib/rbac';
import { buildGrid, parseView, parseAnchor, toISODate } from '@/lib/calendar/grid';
import {
  listCalendarInstalls,
  listUnscheduledSchedulable,
  type CalendarInstall,
} from '@/modules/scheduling/scheduling.service';
import { CalendarBoard } from './calendar-board';

export const metadata: Metadata = {
  title: 'Calendar · Solar Installation CRM',
};

/**
 * Installation calendar (FR-22, UX-DR12). URL params `view` (month|week) and
 * `date` (YYYY-MM-DD anchor) drive a UTC grid; the server fetches only the installs
 * in the visible range plus the unscheduled schedulable projects (the drag source).
 * Scheduling is gated on `calendar:update` — read-only roles see the board without
 * the drag/schedule controls.
 */
export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let actor;
  try {
    actor = await requireRole('calendar', 'read');
  } catch (err) {
    if (err instanceof AuthorizationError) redirect('/dashboard');
    throw err;
  }

  const canSchedule = can(actor.role, 'calendar', 'update');
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

  const view = parseView(first(sp.view));
  const anchor = parseAnchor(first(sp.date));
  const grid = buildGrid(view, anchor);

  const [installs, unscheduled] = await Promise.all([
    listCalendarInstalls(grid.rangeStart, grid.rangeEndExclusive),
    canSchedule ? listUnscheduledSchedulable() : Promise.resolve([]),
  ]);

  // Bucket installs by their UTC day for O(1) cell lookup in the client.
  const installsByDay: Record<string, CalendarInstall[]> = {};
  for (const it of installs) {
    const key = toISODate(it.installDate);
    (installsByDay[key] ??= []).push(it);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Calendar</h1>
          <p className="mt-1 text-sm text-muted-foreground">Installation scheduling</p>
        </div>
      </div>

      <CalendarBoard
        view={grid.view}
        title={grid.title}
        weeks={grid.weeks.map((w) => w.map(toISODate))}
        anchorMonth={anchor.getUTCMonth()}
        prevAnchorISO={grid.prevAnchorISO}
        nextAnchorISO={grid.nextAnchorISO}
        todayISO={grid.todayISO}
        installsByDay={installsByDay}
        unscheduled={unscheduled}
        canSchedule={canSchedule}
      />
    </div>
  );
}
