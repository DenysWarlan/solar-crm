'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AlertCircle, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { statusLabel } from '../projects/status-label';
import { scheduleProjectAction } from './actions';
import type { CalendarInstall, SchedulableProject } from '@/modules/scheduling/scheduling.service';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const STATUS_DOT: Record<string, string> = {
  InstallationPlanned: 'bg-info',
  InProgress: 'bg-primary',
  Completed: 'bg-success',
};

interface Props {
  view: 'month' | 'week';
  title: string;
  /** Weeks of ISO (YYYY-MM-DD) day strings, Monday→Sunday. */
  weeks: string[][];
  /** UTC month of the anchor (0-11) — days outside it render muted in month view. */
  anchorMonth: number;
  prevAnchorISO: string;
  nextAnchorISO: string;
  todayISO: string;
  installsByDay: Record<string, CalendarInstall[]>;
  unscheduled: SchedulableProject[];
  canSchedule: boolean;
}

function hrefFor(view: string, date: string): string {
  return `/calendar?view=${view}&date=${date}`;
}

export function CalendarBoard(props: Props) {
  const { view, title, weeks, anchorMonth, prevAnchorISO, nextAnchorISO, todayISO, installsByDay } = props;
  const router = useRouter();
  const [isScheduling, startSchedule] = useTransition();
  const [dragProjectId, setDragProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function schedule(projectId: string, date: string, endDate?: string) {
    setError(null);
    startSchedule(async () => {
      const res = await scheduleProjectAction(projectId, date, endDate);
      if (!res.ok) {
        setError(res.error ?? 'Could not schedule.');
        return;
      }
      router.refresh();
    });
  }

  function onDropOnDay(date: string, isPast: boolean) {
    if (!dragProjectId) return;
    if (isPast) {
      setError('Installation date can’t be in the past.');
      setDragProjectId(null);
      return;
    }
    const id = dragProjectId;
    setDragProjectId(null);
    schedule(id, date);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
      <div className="space-y-3">
        {/* Toolbar: view toggle + range nav */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-md border border-border p-0.5">
            {(['month', 'week'] as const).map((v) => (
              <Link
                key={v}
                href={hrefFor(v, todayISO)}
                className={cn(
                  'rounded px-3 py-1 text-sm font-medium capitalize',
                  view === v ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
                aria-current={view === v ? 'page' : undefined}
              >
                {v}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={hrefFor(view, prevAnchorISO)}
              aria-label="Previous"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border hover:bg-muted"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="min-w-40 text-center text-sm font-medium">{title}</span>
            <Link
              href={hrefFor(view, nextAnchorISO)}
              aria-label="Next"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border hover:bg-muted"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={hrefFor(view, todayISO)}
              className="ml-1 rounded-md border border-border px-3 py-1 text-sm font-medium hover:bg-muted"
            >
              Today
            </Link>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        ) : null}

        {/* Grid */}
        <div className="overflow-hidden rounded-xl border border-border">
          <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
            {WEEKDAYS.map((d) => (
              <div key={d} className="px-2 py-1.5 text-center">
                {d}
              </div>
            ))}
          </div>
          <div>
            {weeks.map((week, wi) => (
              <div key={wi} className="grid grid-cols-7">
                {week.map((date) => {
                  const dayNum = Number(date.slice(8, 10));
                  const inMonth = view === 'week' || Number(date.slice(5, 7)) - 1 === anchorMonth;
                  const isToday = date === todayISO;
                  const isPast = date < todayISO;
                  const events = installsByDay[date] ?? [];
                  const isDropTarget = props.canSchedule && dragProjectId != null && !isPast;
                  return (
                    <div
                      key={date}
                      onDragOver={
                        isDropTarget ? (e) => e.preventDefault() : undefined
                      }
                      onDrop={props.canSchedule ? () => onDropOnDay(date, isPast) : undefined}
                      className={cn(
                        'min-h-24 border-b border-r border-border p-1.5 last:border-r-0 [&:nth-child(7n)]:border-r-0',
                        view === 'week' && 'min-h-64',
                        !inMonth && 'bg-muted/30 text-muted-foreground',
                        isPast && 'bg-muted/20',
                        isDropTarget && 'ring-2 ring-inset ring-ring',
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span
                          className={cn(
                            'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums',
                            isToday ? 'bg-primary font-semibold text-primary-foreground' : 'text-muted-foreground',
                          )}
                        >
                          {dayNum}
                        </span>
                      </div>
                      <ul className="space-y-1">
                        {events.map((ev) => {
                          const startISO = new Date(ev.installDate).toISOString().slice(0, 10);
                          const endISO = ev.installEndDate
                            ? new Date(ev.installEndDate).toISOString().slice(0, 10)
                            : startISO;
                          const totalDays =
                            Math.round(
                              (Date.parse(`${endISO}T00:00:00Z`) - Date.parse(`${startISO}T00:00:00Z`)) / 86_400_000,
                            ) + 1;
                          const dayIndex =
                            Math.round(
                              (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${startISO}T00:00:00Z`)) / 86_400_000,
                            ) + 1;
                          return (
                            <li key={ev.id}>
                              <Link
                                href={`/projects/${ev.id}`}
                                draggable={props.canSchedule && !isPast}
                                onDragStart={
                                  props.canSchedule && !isPast
                                    ? (e) => {
                                        e.dataTransfer.setData('text/plain', ev.id);
                                        setDragProjectId(ev.id);
                                      }
                                    : undefined
                                }
                                onDragEnd={() => setDragProjectId(null)}
                                className={cn(
                                  'block rounded bg-secondary px-1.5 py-1 text-xs hover:bg-secondary/80',
                                  totalDays > 1 && date !== startISO && 'border-l-2 border-primary/50',
                                )}
                                title={`${ev.clientName} — ${statusLabel(ev.status)}${totalDays > 1 ? ` · ${startISO} → ${endISO}` : ''}`}
                              >
                                <span className="flex items-center gap-1">
                                  <span className={cn('h-2 w-2 shrink-0 rounded-full', STATUS_DOT[ev.status] ?? 'bg-muted-foreground')} aria-hidden="true" />
                                  <span className="truncate font-medium">{ev.clientName}</span>
                                </span>
                                <span className="truncate text-muted-foreground">
                                  {ev.capacityKw} kW · {statusLabel(ev.status)}
                                  {totalDays > 1 ? ` · day ${dayIndex}/${totalDays}` : ''}
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sidebar: unscheduled schedulable projects (drag source + accessible schedule) */}
      {props.canSchedule ? (
        <aside className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            Unscheduled ({props.unscheduled.length})
          </div>
          <p className="text-xs text-muted-foreground">
            Drag a project onto a day, or pick a start and (optional) end date for a
            multi-day installation.
          </p>
          {props.unscheduled.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
              Every schedulable project has a date.
            </p>
          ) : (
            <ul className="space-y-2">
              {props.unscheduled.map((p) => (
                <UnscheduledCard
                  key={p.id}
                  project={p}
                  todayISO={todayISO}
                  disabled={isScheduling}
                  onDragStart={() => setDragProjectId(p.id)}
                  onDragEnd={() => setDragProjectId(null)}
                  onSchedule={(date, endDate) => schedule(p.id, date, endDate)}
                />
              ))}
            </ul>
          )}
        </aside>
      ) : null}
    </div>
  );
}

function UnscheduledCard({
  project,
  todayISO,
  disabled,
  onDragStart,
  onDragEnd,
  onSchedule,
}: {
  project: SchedulableProject;
  todayISO: string;
  disabled: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onSchedule: (date: string, endDate: string) => void;
}) {
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', project.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className="cursor-grab rounded-md border border-border bg-background p-2.5 shadow-sm active:cursor-grabbing"
    >
      <p className="truncate text-sm font-medium text-foreground">{project.clientName}</p>
      <p className="truncate text-xs text-muted-foreground">{project.addressLine}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {project.capacityKw} kW · {statusLabel(project.status)}
      </p>
      <div className="mt-2 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <label className="sr-only" htmlFor={`sched-${project.id}`}>
            Installation start date for {project.clientName}
          </label>
          <input
            id={`sched-${project.id}`}
            type="date"
            min={todayISO}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
          />
          <span className="text-xs text-muted-foreground" aria-hidden="true">
            →
          </span>
          <label className="sr-only" htmlFor={`sched-end-${project.id}`}>
            Installation end date for {project.clientName} (optional)
          </label>
          <input
            id={`sched-end-${project.id}`}
            type="date"
            min={date || todayISO}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
          />
        </div>
        <button
          type="button"
          disabled={disabled || date === ''}
          onClick={() => onSchedule(date, endDate)}
          className="h-8 w-full rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
        >
          Set
        </button>
      </div>
    </li>
  );
}
