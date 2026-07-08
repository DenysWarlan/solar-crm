'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PackageCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { reserveProjectStockAction, toggleInstallStepAction } from '../actions';
import type { ProcurementSummary } from '@/modules/projects/project-procurement.service';
import type { InstallStep } from '@/modules/projects/project-procurement.service';

/**
 * Installation tab: procurement shopping list (required vs reserved vs missing
 * per equipment line, with a "Reserve available stock" top-up) and the
 * installation-step checklist.
 */
export function ProjectInstallationManager({
  projectId,
  procurement,
  steps,
  doneSteps,
  canUpdate,
  procurementActive,
}: {
  projectId: string;
  procurement: ProcurementSummary;
  steps: InstallStep[];
  doneSteps: string[];
  canUpdate: boolean;
  procurementActive: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingStep, setPendingStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const done = new Set(doneSteps);
  const canEdit = canUpdate && procurementActive;

  function onReserve() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await reserveProjectStockAction(projectId);
      if (!res.ok) {
        setError(res.error ?? 'Could not reserve stock.');
        return;
      }
      setNotice(
        res.reserved && res.reserved > 0
          ? `Reserved ${res.reserved} unit${res.reserved === 1 ? '' : 's'} from stock.`
          : 'Nothing to reserve right now — no matching stock available.',
      );
      router.refresh();
    });
  }

  function onToggleStep(stepKey: string, next: boolean) {
    setError(null);
    setNotice(null);
    setPendingStep(stepKey);
    startTransition(async () => {
      const res = await toggleInstallStepAction(projectId, stepKey, next);
      setPendingStep(null);
      if (!res.ok) {
        setError(res.error ?? 'Could not update the step.');
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Shopping list</h3>
            <p className="text-xs text-muted-foreground">
              {procurement.ready
                ? 'All equipment is reserved for this project.'
                : `${procurement.totalMissing} unit${procurement.totalMissing === 1 ? '' : 's'} still missing — buy via Purchases, then reserve here.`}
            </p>
          </div>
          {canEdit && !procurement.ready ? (
            <div className="flex items-center gap-2">
              <Link
                href="/purchases"
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Go to Purchases
              </Link>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={onReserve}
                disabled={isPending || procurement.reservableNow === 0}
              >
                <PackageCheck className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {isPending && pendingStep == null
                  ? 'Reserving…'
                  : `Reserve available stock${procurement.reservableNow > 0 ? ` (${procurement.reservableNow})` : ''}`}
              </Button>
            </div>
          ) : null}
        </div>

        {procurement.lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">No equipment assigned to this project.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Model</th>
                  <th className="px-3 py-2 text-right font-medium">Required</th>
                  <th className="px-3 py-2 text-right font-medium">Reserved</th>
                  <th className="px-3 py-2 text-right font-medium">Missing</th>
                  <th className="px-3 py-2 text-right font-medium">In stock now</th>
                </tr>
              </thead>
              <tbody>
                {procurement.lines.map((l) => (
                  <tr key={l.lineId} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">
                      <span className="font-medium text-foreground">
                        {l.manufacturer} {l.model}
                      </span>
                      <span className="ml-2 text-xs text-muted-foreground">{l.categoryLabel}</span>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground">{l.required}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground">{l.reserved}</td>
                    <td
                      className={cn(
                        'px-3 py-2 text-right tabular-nums',
                        l.missing > 0 ? 'font-semibold text-destructive' : 'text-muted-foreground',
                      )}
                    >
                      {l.missing}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">{l.available}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Installation checklist</h3>
          <p className="text-xs text-muted-foreground">
            {done.size} of {steps.length} steps done
            {!procurementActive ? ' · available from Contract Signed' : ''}
          </p>
        </div>
        <ol className="max-w-md space-y-1 rounded-lg border border-border p-3">
          {steps.map((step, i) => {
            const checked = done.has(step.key);
            return (
              <li key={step.key}>
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/50',
                    !canEdit && 'cursor-default',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!canEdit || (isPending && pendingStep === step.key)}
                    onChange={(e) => onToggleStep(step.key, e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  <span
                    className={cn(
                      'text-sm',
                      checked ? 'text-muted-foreground line-through' : 'text-foreground',
                    )}
                  >
                    {i + 1}. {step.label}
                  </span>
                </label>
              </li>
            );
          })}
        </ol>
      </section>

      {notice ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-foreground">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
