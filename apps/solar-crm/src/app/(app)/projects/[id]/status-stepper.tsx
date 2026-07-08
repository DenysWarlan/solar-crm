'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, PackageCheck, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { statusLabel } from '../status-label';
import { transitionProjectAction } from '../actions';
import {
  PIPELINE,
  isTerminal,
  type TransitionOption,
} from '@/modules/projects/project-workflow.service';
import type { ProjectStatusValue } from '@/modules/projects/project.service';

/**
 * Guarded status stepper (FR-9, AD-4, UX-DR5). Renders the pipeline with the
 * current step highlighted and offers every legal transition passed in by the
 * server. Non-inventory moves apply immediately; inventory-linked moves
 * (Contract Signed → reserve, Completed → consume, Cancelled → release) are
 * gated behind an inline confirmation that spells out the stock effect. A
 * shortfall reply points the user to Purchases; nothing is committed on
 * failure so the user can safely retry after refreshing.
 */

/** Human sentence describing the stock side-effect of an inventory-linked move. */
function inventoryEffectText(option: TransitionOption): string {
  if (option.direction === 'cancel') {
    return 'Cancelling releases any stock reserved for this project back to Available. This is terminal and cannot be undone.';
  }
  if (option.to === 'ContractSigned') {
    return 'Advancing to Contract Signed reserves whatever stock is available for each assigned equipment line. Anything missing appears on the Installation tab shopping list — the move is never blocked by stock.';
  }
  if (option.to === 'Completed') {
    return 'Completing requires every equipment line to be fully reserved, then consumes the reserved stock permanently. This is terminal and cannot be undone.';
  }
  return 'This move adjusts inventory for the assigned equipment.';
}

export function StatusStepper({
  projectId,
  status,
  transitions,
  canUpdate,
}: {
  projectId: string;
  status: ProjectStatusValue;
  transitions: TransitionOption[];
  canUpdate: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shortfall, setShortfall] = useState(false);
  const [confirming, setConfirming] = useState<TransitionOption | null>(null);

  const currentIndex = PIPELINE.indexOf(status);
  const terminal = isTerminal(status);
  const forward = transitions.find((t) => t.direction === 'forward');
  const backward = transitions.find((t) => t.direction === 'backward');
  const cancel = transitions.find((t) => t.direction === 'cancel');

  function run(option: TransitionOption) {
    setError(null);
    setShortfall(false);
    startTransition(async () => {
      const res = await transitionProjectAction(projectId, option.to);
      if (!res.ok) {
        setShortfall(!!res.shortfall);
        setError(res.error ?? 'Could not change status.');
        setConfirming(null);
        return;
      }
      setConfirming(null);
      router.refresh();
    });
  }

  /** Inventory-linked moves open a confirmation; plain moves apply immediately. */
  function onPick(option: TransitionOption) {
    setError(null);
    setShortfall(false);
    if (option.requiresInventory) {
      setConfirming(option);
      return;
    }
    run(option);
  }

  return (
    <div className="space-y-4">
      <ol className="flex flex-wrap items-center gap-2" aria-label="Project status pipeline">
        {PIPELINE.map((s, i) => {
          const isCurrent = s === status;
          const done = currentIndex >= 0 && i < currentIndex;
          return (
            <li key={s} className="flex items-center gap-2">
              <span
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                  isCurrent
                    ? 'border-primary bg-primary/10 text-foreground'
                    : done
                      ? 'border-border bg-muted text-muted-foreground'
                      : 'border-dashed border-border text-muted-foreground',
                )}
              >
                {done ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                {statusLabel(s)}
              </span>
              {i < PIPELINE.length - 1 ? (
                <span className="text-muted-foreground" aria-hidden="true">
                  ›
                </span>
              ) : null}
            </li>
          );
        })}
        {status === 'Cancelled' ? (
          <li>
            <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              Cancelled (terminal)
            </span>
          </li>
        ) : null}
      </ol>

      {error ? (
        <div
          role="alert"
          className="space-y-1 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{error}</p>
          {shortfall ? (
            <p>
              <Link href="/purchases" className="font-medium underline underline-offset-4">
                Go to Purchases
              </Link>{' '}
              to add stock, then try again.
            </p>
          ) : null}
        </div>
      ) : null}

      {terminal ? (
        <p className="text-sm text-muted-foreground">
          This project is in a terminal state; no further transitions are available from the
          stepper.
        </p>
      ) : !canUpdate ? (
        <p className="text-sm text-muted-foreground">You do not have permission to change status.</p>
      ) : confirming ? (
        <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-500"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {confirming.direction === 'cancel'
                  ? 'Cancel this project?'
                  : `Move to ${statusLabel(confirming.to)}?`}
              </p>
              <p className="text-sm text-muted-foreground">{inventoryEffectText(confirming)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={confirming.direction === 'cancel' ? 'destructive' : 'default'}
              disabled={isPending}
              onClick={() => run(confirming)}
            >
              {isPending
                ? 'Applying…'
                : confirming.direction === 'cancel'
                  ? 'Confirm cancel'
                  : `Confirm move to ${statusLabel(confirming.to)}`}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => setConfirming(null)}
            >
              Keep current status
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {backward ? (
            <Button variant="outline" size="sm" disabled={isPending} onClick={() => onPick(backward)}>
              <ArrowLeft className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Back to {statusLabel(backward.to)}
            </Button>
          ) : null}
          {forward ? (
            <Button size="sm" disabled={isPending} onClick={() => onPick(forward)}>
              {forward.requiresInventory ? (
                <PackageCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              ) : null}
              Advance to {statusLabel(forward.to)}
              <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          ) : null}
          {cancel ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={() => onPick(cancel)}
              className="text-destructive hover:text-destructive"
            >
              <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Cancel project
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
