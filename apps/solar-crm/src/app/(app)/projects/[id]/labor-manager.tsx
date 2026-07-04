'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { addProjectLaborAction, removeProjectLaborAction } from '../actions';
import type { ProjectLaborLine } from '@/modules/projects/project-labor.service';

/**
 * Project labor tab (project cost tracking). Lists free-text work lines with
 * their quantity, unit price, and running line/grand totals, and — while the
 * project is not terminal — offers a form to add a new line (work description,
 * quantity, unit price).
 */
export function ProjectLaborManager({
  projectId,
  lines,
  totalCost,
  canEdit,
}: {
  projectId: string;
  lines: ProjectLaborLine[];
  totalCost: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);

  function onAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await addProjectLaborAction(projectId, { description, quantity, unitPrice });
      if (!res.ok) {
        setError(
          res.fieldErrors?.description ??
            res.fieldErrors?.quantity ??
            res.fieldErrors?.unitPrice ??
            res.error ??
            'Could not add the labor line.',
        );
        return;
      }
      setDescription('');
      setQuantity('1');
      setUnitPrice('');
      router.refresh();
    });
  }

  function onRemove(lineId: string) {
    setError(null);
    setPendingRemoveId(lineId);
    startTransition(async () => {
      const res = await removeProjectLaborAction(projectId, lineId);
      setPendingRemoveId(null);
      if (!res.ok) {
        setError(res.error ?? 'Could not remove the line.');
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {canEdit ? (
        <form
          onSubmit={onAdd}
          className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-4"
        >
          <div className="min-w-56 flex-1 space-y-1.5">
            <Label htmlFor="pl-description">Work</Label>
            <Input
              id="pl-description"
              value={description}
              placeholder="e.g. Roof mounting installation"
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={!!error}
            />
          </div>
          <div className="w-28 space-y-1.5">
            <Label htmlFor="pl-quantity">Quantity</Label>
            <Input
              id="pl-quantity"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div className="w-36 space-y-1.5">
            <Label htmlFor="pl-unit-price">Unit price</Label>
            <Input
              id="pl-unit-price"
              inputMode="decimal"
              value={unitPrice}
              placeholder="0.00"
              onChange={(e) => setUnitPrice(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={isPending}>
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {isPending && !pendingRemoveId ? 'Adding…' : 'Add'}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Labor is locked once the project is completed or cancelled.
        </p>
      )}

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">No labor added yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Work</th>
                <th className="py-2 pr-4 text-right font-medium">Unit price</th>
                <th className="py-2 pr-4 text-right font-medium">Qty</th>
                <th className="py-2 pr-4 text-right font-medium">Line total</th>
                {canEdit ? <th className="py-2 font-medium" /> : null}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b border-border last:border-0">
                  <td className="py-2 pr-4">
                    <span className="font-medium text-foreground">{l.description}</span>
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums text-foreground">{l.unitPrice}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-foreground">{l.quantity}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-foreground">{l.lineTotal}</td>
                  {canEdit ? (
                    <td className="py-2 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => onRemove(l.id)}
                        aria-label={`Remove ${l.description}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {pendingRemoveId === l.id ? 'Removing…' : ''}
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="py-2 pr-4 text-right text-xs font-medium text-muted-foreground">
                  Total labor
                </td>
                <td className="py-2 pr-4 text-right text-sm font-semibold tabular-nums text-foreground">
                  {totalCost}
                </td>
                {canEdit ? <td /> : null}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
