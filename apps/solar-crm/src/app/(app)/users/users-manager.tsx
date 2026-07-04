'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ShieldCheck, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { USER_ROLES, roleLabel } from '@/lib/schemas';
import {
  createUserAction,
  updateUserRoleAction,
  setUserActiveAction,
  type UserActionResult,
} from './actions';

interface UserRow {
  id: string;
  email: string;
  name: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
}

interface Props {
  users: UserRow[];
  activeAdminCount: number;
  currentUserId: string;
}

const LAST_ADMIN_TOOLTIP =
  'Add a second Admin before you can change or deactivate this account.';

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

export function UsersManager({ users, activeAdminCount, currentUserId }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function run(fn: () => Promise<UserActionResult>, onOk?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? 'Something went wrong.');
        return;
      }
      onOk?.();
      router.refresh();
    });
  }

  function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    run(
      () => createUserAction(fd),
      () => formRef.current?.reset(),
    );
  }

  return (
    <div className="space-y-6">
      {error ? <ErrorBanner message={error} /> : null}

      <form
        ref={formRef}
        onSubmit={onCreate}
        className="grid grid-cols-1 gap-3 rounded-md border border-border p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
      >
        <div className="space-y-1">
          <label htmlFor="new-email" className="block text-xs font-medium text-muted-foreground">Email</label>
          <input
            id="new-email"
            name="email"
            type="email"
            required
            disabled={pending}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="new-name" className="block text-xs font-medium text-muted-foreground">Name (optional)</label>
          <input
            id="new-name"
            name="name"
            type="text"
            disabled={pending}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="new-role" className="block text-xs font-medium text-muted-foreground">Role</label>
          <select
            id="new-role"
            name="role"
            defaultValue="Viewer"
            disabled={pending}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>{roleLabel(r)}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="new-password" className="block text-xs font-medium text-muted-foreground">Initial password</label>
          <input
            id="new-password"
            name="password"
            type="password"
            required
            minLength={8}
            disabled={pending}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Add user
        </button>
      </form>

      <ul className="divide-y divide-border rounded-md border border-border">
        {users.map((u) => {
          const isLastAdmin = u.role === 'Admin' && u.isActive && activeAdminCount <= 1;
          const isSelf = u.id === currentUserId;
          return (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-sm font-medium text-foreground">
                  {u.name ?? u.email}
                  {u.role === 'Admin' ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-label="Admin" />
                  ) : null}
                  {!u.isActive ? (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                      Inactive
                    </span>
                  ) : null}
                </p>
                <p className="truncate text-xs text-muted-foreground">{u.email}</p>
              </div>

              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor={`role-${u.id}`}>Role for {u.email}</label>
                <select
                  id={`role-${u.id}`}
                  value={u.role}
                  disabled={pending || isLastAdmin}
                  title={isLastAdmin ? LAST_ADMIN_TOOLTIP : undefined}
                  onChange={(e) => run(() => updateUserRoleAction(u.id, e.target.value))}
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs disabled:opacity-50"
                >
                  {USER_ROLES.map((r) => (
                    <option key={r} value={r}>{roleLabel(r)}</option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={pending || (u.isActive && isLastAdmin)}
                  title={u.isActive && isLastAdmin ? LAST_ADMIN_TOOLTIP : undefined}
                  onClick={() => run(() => setUserActiveAction(u.id, !u.isActive))}
                  className={cn(
                    'inline-flex h-8 items-center rounded-md border px-2.5 text-xs font-medium disabled:opacity-50',
                    u.isActive
                      ? 'border-border text-muted-foreground hover:bg-muted'
                      : 'border-primary/40 bg-primary/10 text-foreground hover:bg-primary/20',
                  )}
                >
                  {u.isActive ? 'Deactivate' : 'Activate'}
                </button>
                {isSelf ? (
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground">You</span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {activeAdminCount <= 1 ? (
        <p className="text-xs text-muted-foreground">
          There is only one active Admin. Add a second Admin to enable changing or
          deactivating the current one.
        </p>
      ) : null}
    </div>
  );
}
