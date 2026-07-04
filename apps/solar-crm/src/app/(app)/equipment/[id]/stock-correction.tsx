'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { correctStockAction } from '../../inventory/actions';

/**
 * Manual stock correction control (FR-13, Story 3.5). Warehouse Managers open an
 * inline form to set the physically-counted Total; the server recomputes
 * Available = Total − Reserved and re-asserts the invariant. Reserved is shown
 * read-only as the floor the corrected total cannot go below.
 */
export function StockCorrection({
  equipmentId,
  currentTotal,
  reserved,
}: {
  equipmentId: string;
  currentTotal: number;
  reserved: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(currentTotal));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await correctStockAction(equipmentId, { total: value });
      if (!res.ok) {
        setError(res.fieldErrors?.total ?? res.error ?? 'Could not apply correction.');
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        Correct stock
      </Button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3 rounded-lg border border-border p-3">
      <div className="space-y-1.5">
        <Label htmlFor="stock-total">Counted total</Label>
        <Input
          id="stock-total"
          inputMode="numeric"
          className="w-32"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!!error}
          autoFocus
        />
        <p className="text-xs text-muted-foreground">Reserved {reserved} stays committed.</p>
      </div>
      <div className="flex items-center gap-2 pb-1">
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? 'Saving…' : 'Apply'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setValue(String(currentTotal));
            setError(null);
          }}
          disabled={isPending}
        >
          Cancel
        </Button>
      </div>
      {error ? (
        <p role="alert" className="w-full text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
