'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  addProjectEquipmentAction,
  removeProjectEquipmentAction,
} from '../actions';
import type {
  EquipmentPickerOption,
  ProjectEquipmentLine,
} from '@/modules/projects/project-equipment.service';

/**
 * Project equipment tab (FR-8, AD-8). Lists assigned lines with their snapshot
 * unit price and running total, and — before Contract Signed — offers a picker
 * that shows live Available inline and warns (does not block) when the chosen
 * quantity exceeds it. Removing a line and the total are both driven off the
 * server lines; the snapshot means the total ignores later re-pricing/archiving.
 */
export function ProjectEquipmentManager({
  projectId,
  lines,
  totalCost,
  options,
  canEdit,
}: {
  projectId: string;
  lines: ProjectEquipmentLine[];
  totalCost: string;
  options: EquipmentPickerOption[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [equipmentId, setEquipmentId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);

  const assignedIds = useMemo(() => new Set(lines.map((l) => l.equipmentId)), [lines]);
  const selectable = useMemo(
    () => options.filter((o) => !assignedIds.has(o.id)),
    [options, assignedIds],
  );
  const selected = options.find((o) => o.id === equipmentId) ?? null;
  const qtyNum = Number(quantity);
  const qtyValid = Number.isInteger(qtyNum) && qtyNum > 0;
  const pickerOverAvailable = selected != null && qtyValid && qtyNum > selected.available;

  function onAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!equipmentId) {
      setError('Select an equipment model to add.');
      return;
    }
    startTransition(async () => {
      const res = await addProjectEquipmentAction(projectId, { equipmentId, quantity });
      if (!res.ok) {
        setError(res.fieldErrors?.quantity ?? res.error ?? 'Could not add equipment.');
        return;
      }
      setEquipmentId('');
      setQuantity('1');
      router.refresh();
    });
  }

  function onRemove(lineId: string) {
    setError(null);
    setPendingRemoveId(lineId);
    startTransition(async () => {
      const res = await removeProjectEquipmentAction(projectId, lineId);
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
            <Label htmlFor="pe-equipment">Equipment model</Label>
            <select
              id="pe-equipment"
              value={equipmentId}
              onChange={(e) => setEquipmentId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">Select a model…</option>
              {selectable.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.manufacturer} {o.model} · {o.categoryLabel} · {o.available} available
                </option>
              ))}
            </select>
          </div>
          <div className="w-28 space-y-1.5">
            <Label htmlFor="pe-quantity">Quantity</Label>
            <Input
              id="pe-quantity"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-invalid={!!error}
            />
          </div>
          <Button type="submit" size="sm" disabled={isPending}>
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            {isPending && !pendingRemoveId ? 'Adding…' : 'Add'}
          </Button>
          {selected ? (
            <p className="w-full text-xs text-muted-foreground">
              Unit price {selected.price} will be snapshotted onto the line.
              {pickerOverAvailable ? (
                <span className="ml-1 inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-500">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Quantity exceeds {selected.available} available.
                </span>
              ) : null}
            </p>
          ) : null}
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Equipment is locked once the project reaches Contract Signed.
        </p>
      )}

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {lines.length === 0 ? (
        <p className="text-sm text-muted-foreground">No equipment assigned yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-medium text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Model</th>
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 pr-4 text-right font-medium">Unit price</th>
                <th className="py-2 pr-4 text-right font-medium">Qty</th>
                <th className="py-2 pr-4 text-right font-medium">Available</th>
                <th className="py-2 pr-4 text-right font-medium">Line total</th>
                {canEdit ? <th className="py-2 font-medium" /> : null}
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b border-border last:border-0">
                  <td className="py-2 pr-4">
                    <span className="font-medium text-foreground">
                      {l.manufacturer} {l.model}
                    </span>
                    {l.archived ? (
                      <span className="ml-2 inline-flex items-center rounded-full border border-border bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                        archived
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-4 text-muted-foreground">{l.categoryLabel}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-foreground">{l.unitPrice}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-foreground">{l.quantity}</td>
                  <td
                    className={cn(
                      'py-2 pr-4 text-right tabular-nums',
                      l.overAvailable ? 'font-medium text-amber-600 dark:text-amber-500' : 'text-muted-foreground',
                    )}
                  >
                    <span className="inline-flex items-center justify-end gap-1">
                      {l.overAvailable ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                      {l.available}
                    </span>
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums text-foreground">{l.lineTotal}</td>
                  {canEdit ? (
                    <td className="py-2 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => onRemove(l.id)}
                        aria-label={`Remove ${l.manufacturer} ${l.model}`}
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
                <td colSpan={5} className="py-2 pr-4 text-right text-xs font-medium text-muted-foreground">
                  Total cost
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
