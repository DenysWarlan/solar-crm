/**
 * Pure calendar-grid math for the installation calendar (FR-22, UX-DR12).
 *
 * Everything is computed in **UTC** and installs are stored at UTC midnight, so a
 * scheduled day never drifts across a DST boundary or the local/UTC offset
 * (FR-22: "no off-by-one across DST/UTC"). No Prisma, no React — just dates, so
 * the same helper drives the server range query and the rendered grid.
 */
export type CalendarView = 'month' | 'week';

const DAY_MS = 86_400_000;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Coerce a query value to a supported view (defaults to month). */
export function parseView(raw?: string | null): CalendarView {
  return raw === 'week' ? 'week' : 'month';
}

/** Strip a Date to its UTC calendar day (00:00:00.000Z). */
export function utcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Today as a UTC calendar day. */
export function todayUtc(): Date {
  return utcDay(new Date());
}

/** Parse a YYYY-MM-DD anchor to a UTC day, falling back to today. */
export function parseAnchor(raw?: string | null): Date {
  if (raw) {
    const d = new Date(`${raw}T00:00:00.000Z`);
    if (!Number.isNaN(d.getTime())) return utcDay(d);
  }
  return todayUtc();
}

/** UTC day → YYYY-MM-DD. */
export function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Monday-based weekday index (Mon = 0 … Sun = 6). */
function mondayIndex(d: Date): number {
  return (d.getUTCDay() + 6) % 7;
}

/** The Monday that opens the week containing `d`. */
function startOfWeek(d: Date): Date {
  return new Date(d.getTime() - mondayIndex(d) * DAY_MS);
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY_MS);
}

export interface CalendarGrid {
  view: CalendarView;
  anchor: Date;
  /** Weeks of the grid; each inner array is 7 UTC days, Monday→Sunday. */
  weeks: Date[][];
  /** Inclusive first day of the query range. */
  rangeStart: Date;
  /** Exclusive last day of the query range (rangeStart of the day after the grid). */
  rangeEndExclusive: Date;
  /** Human title, e.g. "July 2026" or "Jun 30 – Jul 6, 2026". */
  title: string;
  prevAnchorISO: string;
  nextAnchorISO: string;
  todayISO: string;
}

function label(d: Date): string {
  return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}`;
}

/**
 * Build the visible grid for a view + anchor. Month view is a fixed 6-week (42-day)
 * grid opening on the Monday on/before the 1st; week view is the single Mon→Sun
 * week containing the anchor. The prev/next anchors page by month or by week.
 */
export function buildGrid(view: CalendarView, anchor: Date): CalendarGrid {
  const todayISO = toISODate(todayUtc());

  if (view === 'week') {
    const start = startOfWeek(anchor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const end = days[6];
    return {
      view,
      anchor,
      weeks: [days],
      rangeStart: start,
      rangeEndExclusive: addDays(end, 1),
      title:
        start.getUTCMonth() === end.getUTCMonth()
          ? `${label(start)}–${end.getUTCDate()}, ${end.getUTCFullYear()}`
          : `${label(start)} – ${label(end)}, ${end.getUTCFullYear()}`,
      prevAnchorISO: toISODate(addDays(start, -7)),
      nextAnchorISO: toISODate(addDays(start, 7)),
      todayISO,
    };
  }

  const y = anchor.getUTCFullYear();
  const m = anchor.getUTCMonth();
  const firstOfMonth = new Date(Date.UTC(y, m, 1));
  const gridStart = startOfWeek(firstOfMonth);
  const weeks: Date[][] = [];
  for (let w = 0; w < 6; w++) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(gridStart, w * 7 + i)));
  }
  const lastCell = weeks[5][6];
  return {
    view,
    anchor,
    weeks,
    rangeStart: gridStart,
    rangeEndExclusive: addDays(lastCell, 1),
    title: `${MONTHS[m]} ${y}`,
    prevAnchorISO: toISODate(new Date(Date.UTC(y, m - 1, 1))),
    nextAnchorISO: toISODate(new Date(Date.UTC(y, m + 1, 1))),
    todayISO,
  };
}
