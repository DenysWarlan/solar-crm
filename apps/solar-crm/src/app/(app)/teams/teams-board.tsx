'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AlertCircle, Plus, Trash2, UsersRound, Wrench, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { statusLabel } from '../projects/status-label';
import {
  createTeamAction,
  renameTeamAction,
  deleteTeamAction,
  setTeamMembersAction,
  createInstallerAction,
  deleteInstallerAction,
  assignTeamAction,
  unassignProjectAction,
  type ActionResult,
} from './actions';

interface Installer {
  id: string;
  name: string;
  teamCount: number;
}
interface Team {
  id: string;
  name: string;
  members: Array<{ id: string; name: string }>;
  futureAssignmentCount: number;
  assignable: boolean;
}
interface Project {
  id: string;
  clientName: string;
  addressLine: string;
  installDate: string | Date;
  status: string;
  assignedTeamId: string | null;
  assignedTeamName: string | null;
}

interface Props {
  teams: Team[];
  installers: Installer[];
  projects: Project[];
  canManage: boolean;
}

function fmtDay(d: string | Date): string {
  const iso = typeof d === 'string' ? d : d.toISOString();
  return new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p>{message}</p>
    </div>
  );
}

export function TeamsBoard({ teams, installers, projects, canManage }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function act(fn: () => Promise<ActionResult>) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? 'Something went wrong.');
        return;
      }
      router.refresh();
    });
  }

  const assignableTeams = teams.filter((t) => t.assignable);

  return (
    <div className="space-y-6">
      {error ? <ErrorBanner message={error} /> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <InstallersPanel
          installers={installers}
          canManage={canManage}
          pending={pending}
          onCreate={(name) => act(() => createInstallerAction(name))}
          onDelete={(id) => act(() => deleteInstallerAction(id))}
        />
        <TeamsPanel
          teams={teams}
          installers={installers}
          canManage={canManage}
          pending={pending}
          onCreate={(name) => act(() => createTeamAction(name))}
          onRename={(id, name) => act(() => renameTeamAction(id, name))}
          onDelete={(id) => act(() => deleteTeamAction(id))}
          onSetMembers={(id, ids) => act(() => setTeamMembersAction(id, ids))}
        />
      </div>

      <AssignmentsPanel
        projects={projects}
        teams={assignableTeams}
        canManage={canManage}
        pending={pending}
        onAssign={(projectId, teamId) => act(() => assignTeamAction(projectId, teamId))}
        onClear={(projectId) => act(() => unassignProjectAction(projectId))}
      />
    </div>
  );
}

function SectionCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof UsersRound;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border">
      <header className="flex items-center gap-2 border-b border-border px-4 py-3 text-sm font-medium">
        <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        {title}
      </header>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

function AddRow({
  placeholder,
  label,
  disabled,
  onAdd,
}: {
  placeholder: string;
  label: string;
  disabled: boolean;
  onAdd: (value: string) => void;
}) {
  const [value, setValue] = useState('');
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.trim();
        if (!v) return;
        onAdd(v);
        setValue('');
      }}
    >
      <input
        aria-label={label}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
      />
      <button
        type="submit"
        disabled={disabled || value.trim() === ''}
        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Add
      </button>
    </form>
  );
}

function InstallersPanel({
  installers,
  canManage,
  pending,
  onCreate,
  onDelete,
}: {
  installers: Installer[];
  canManage: boolean;
  pending: boolean;
  onCreate: (name: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <SectionCard title={`Installers (${installers.length})`} icon={Wrench}>
      {canManage ? (
        <AddRow placeholder="New installer name" label="New installer name" disabled={pending} onAdd={onCreate} />
      ) : null}
      {installers.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
          No installers yet.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {installers.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground">
                  {i.teamCount} team{i.teamCount === 1 ? '' : 's'}
                </p>
              </div>
              {canManage ? (
                <button
                  type="button"
                  aria-label={`Delete ${i.name}`}
                  disabled={pending}
                  onClick={() => onDelete(i.id)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function TeamsPanel({
  teams,
  installers,
  canManage,
  pending,
  onCreate,
  onRename,
  onDelete,
  onSetMembers,
}: {
  teams: Team[];
  installers: Installer[];
  canManage: boolean;
  pending: boolean;
  onCreate: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onSetMembers: (id: string, ids: string[]) => void;
}) {
  return (
    <SectionCard title={`Teams (${teams.length})`} icon={UsersRound}>
      {canManage ? (
        <AddRow placeholder="New team name" label="New team name" disabled={pending} onAdd={onCreate} />
      ) : null}
      {teams.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
          No teams yet.
        </p>
      ) : (
        <ul className="space-y-3">
          {teams.map((t) => (
            <TeamRow
              key={t.id}
              team={t}
              installers={installers}
              canManage={canManage}
              pending={pending}
              onRename={onRename}
              onDelete={onDelete}
              onSetMembers={onSetMembers}
            />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function TeamRow({
  team,
  installers,
  canManage,
  pending,
  onRename,
  onDelete,
  onSetMembers,
}: {
  team: Team;
  installers: Installer[];
  canManage: boolean;
  pending: boolean;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onSetMembers: (id: string, ids: string[]) => void;
}) {
  const [editing, setEditing] = useState(false);
  const memberIds = new Set(team.members.map((m) => m.id));

  function toggle(installerId: string, checked: boolean) {
    const next = new Set(memberIds);
    if (checked) next.add(installerId);
    else next.delete(installerId);
    onSetMembers(team.id, [...next]);
  }

  return (
    <li className="rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{team.name}</span>
          {team.assignable ? (
            <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Assignable</span>
          ) : (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Empty</span>
          )}
          {team.futureAssignmentCount > 0 ? (
            <span className="rounded-full bg-info/15 px-2 py-0.5 text-xs text-info">
              {team.futureAssignmentCount} upcoming
            </span>
          ) : null}
        </div>
        {canManage ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
            >
              {editing ? 'Done' : 'Edit'}
            </button>
            <button
              type="button"
              aria-label={`Delete ${team.name}`}
              disabled={pending}
              onClick={() => onDelete(team.id)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <p className="mt-1 text-xs text-muted-foreground">
        {team.members.length === 0
          ? 'No installers'
          : team.members.map((m) => m.name).join(', ')}
      </p>

      {editing && canManage ? (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          <RenameRow name={team.name} disabled={pending} onRename={(n) => onRename(team.id, n)} />
          <p className="text-xs font-medium text-muted-foreground">Members</p>
          {installers.length === 0 ? (
            <p className="text-xs text-muted-foreground">Add installers first.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-1">
              {installers.map((i) => (
                <li key={i.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={memberIds.has(i.id)}
                      disabled={pending}
                      onChange={(e) => toggle(i.id, e.target.checked)}
                      className="h-4 w-4 rounded border-input"
                    />
                    <span className="truncate">{i.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </li>
  );
}

function RenameRow({
  name,
  disabled,
  onRename,
}: {
  name: string;
  disabled: boolean;
  onRename: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.trim();
        if (!v || v === name) return;
        onRename(v);
      }}
    >
      <input
        aria-label="Team name"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
      />
      <button
        type="submit"
        disabled={disabled || value.trim() === '' || value.trim() === name}
        className="h-8 shrink-0 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
      >
        Rename
      </button>
    </form>
  );
}

function AssignmentsPanel({
  projects,
  teams,
  canManage,
  pending,
  onAssign,
  onClear,
}: {
  projects: Project[];
  teams: Team[];
  canManage: boolean;
  pending: boolean;
  onAssign: (projectId: string, teamId: string) => void;
  onClear: (projectId: string) => void;
}) {
  return (
    <SectionCard title={`Scheduled installs (${projects.length})`} icon={UsersRound}>
      {projects.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
          No scheduled installs to assign.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {projects.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{p.clientName}</p>
                <p className="truncate text-xs text-muted-foreground">{p.addressLine}</p>
                <p className="text-xs text-muted-foreground">
                  {fmtDay(p.installDate)} · {statusLabel(p.status)}
                </p>
              </div>
              {canManage ? (
                <AssignControl
                  project={p}
                  teams={teams}
                  pending={pending}
                  onAssign={onAssign}
                  onClear={onClear}
                />
              ) : (
                <span className="text-sm text-muted-foreground">
                  {p.assignedTeamName ?? 'Unassigned'}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function AssignControl({
  project,
  teams,
  pending,
  onAssign,
  onClear,
}: {
  project: Project;
  teams: Team[];
  pending: boolean;
  onAssign: (projectId: string, teamId: string) => void;
  onClear: (projectId: string) => void;
}) {
  const [teamId, setTeamId] = useState(project.assignedTeamId ?? '');
  return (
    <div className="flex items-center gap-1.5">
      <label className="sr-only" htmlFor={`assign-${project.id}`}>
        Crew for {project.clientName}
      </label>
      <select
        id={`assign-${project.id}`}
        value={teamId}
        disabled={pending}
        onChange={(e) => setTeamId(e.target.value)}
        className={cn('h-9 rounded-md border border-input bg-background px-2 text-sm')}
      >
        <option value="">Unassigned</option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending || teamId === '' || teamId === project.assignedTeamId}
        onClick={() => onAssign(project.id, teamId)}
        className="h-9 shrink-0 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
      >
        Assign
      </button>
      {project.assignedTeamId ? (
        <button
          type="button"
          aria-label={`Clear crew for ${project.clientName}`}
          disabled={pending}
          onClick={() => {
            setTeamId('');
            onClear(project.id);
          }}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
