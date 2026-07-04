'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { requestResetAction, type ResetRequestState } from './reset-actions';

const initialState: ResetRequestState = {};

export function ResetPasswordRequest() {
  const [state, formAction, isPending] = useActionState(
    requestResetAction,
    initialState
  );

  return (
    <section className="max-w-md rounded-xl border border-border bg-background p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Reset a user&apos;s password</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Issues a single-use reset link and signs the user out of all sessions.
      </p>

      <form action={formAction} className="mt-4 space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="reset-email">User email</Label>
          <Input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="off"
            required
            placeholder="user@example.com"
            disabled={isPending}
          />
        </div>

        {state.message ? (
          <p
            role="status"
            className="rounded-md bg-success/10 px-3 py-2 text-sm text-success"
          >
            {state.message}
          </p>
        ) : null}
        {state.error ? (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {state.error}
          </p>
        ) : null}

        <Button type="submit" disabled={isPending}>
          {isPending ? 'Issuing…' : 'Issue reset link'}
        </Button>
      </form>
    </section>
  );
}
