'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { applyClampCalculationAction } from '../actions';
import type { EquipmentPickerOption } from '@/modules/projects/project-equipment.service';

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Parse the "panels per field" input. A single number applies to every field
 * (`fields` × that count); a comma/space-separated list defines one field per
 * entry (and overrides the fields count). Returns null when invalid.
 */
function parseFields(fieldsRaw: string, panelsRaw: string): number[] | null {
  const parts = panelsRaw
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(Number);
  if (parts.length === 0 || parts.some((n) => !Number.isInteger(n) || n <= 0)) return null;
  if (parts.length > 1) return parts;
  const fields = Number(fieldsRaw);
  if (!Number.isInteger(fields) || fields <= 0) return null;
  return Array(fields).fill(parts[0]);
}

/**
 * Mounting clamp calculator. Each field (row of panels) needs 4 end clamps;
 * between adjacent panels in a field sit 2 mid clamps, so a field of N panels
 * needs 2×(N−1) mid clamps. The result is written onto the project's equipment
 * list (upsert — recalculating updates the clamp lines, never duplicates).
 */
export function ClampCalculator({
  projectId,
  options,
}: {
  projectId: string;
  options: EquipmentPickerOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [fieldsRaw, setFieldsRaw] = useState('1');
  const [panelsRaw, setPanelsRaw] = useState('');
  const [endId, setEndId] = useState('');
  const [midId, setMidId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parsed = panelsRaw.trim() ? parseFields(fieldsRaw, panelsRaw) : null;
  const endQty = parsed ? parsed.length * 4 : null;
  const midQty = parsed ? parsed.reduce((sum, n) => sum + 2 * (n - 1), 0) : null;

  function onApply(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (endQty == null || midQty == null) {
      setError('Enter whole numbers for fields and panels per field.');
      return;
    }
    if (!endId || (midQty > 0 && !midId)) {
      setError('Select the clamp equipment models to add.');
      return;
    }
    startTransition(async () => {
      const res = await applyClampCalculationAction(projectId, {
        endEquipmentId: endId,
        endQuantity: endQty,
        midEquipmentId: midId || endId,
        midQuantity: midQty,
      });
      if (!res.ok) {
        setError(res.error ?? 'Could not add the clamp lines.');
        return;
      }
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={onApply}
      className="space-y-3 rounded-lg border border-border bg-muted/30 p-4"
    >
      <div>
        <p className="text-sm font-medium text-foreground">Clamp calculator</p>
        <p className="text-xs text-muted-foreground">
          4 end clamps per field, 2 mid clamps between adjacent panels. Enter one
          panel count for identical fields, or a comma-separated list (e.g. 10, 8, 12)
          for different fields.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-24 space-y-1.5">
          <Label htmlFor="cc-fields">Fields</Label>
          <Input
            id="cc-fields"
            inputMode="numeric"
            value={fieldsRaw}
            onChange={(e) => setFieldsRaw(e.target.value)}
          />
        </div>
        <div className="w-44 space-y-1.5">
          <Label htmlFor="cc-panels">Panels per field</Label>
          <Input
            id="cc-panels"
            placeholder="e.g. 10 or 10, 8, 12"
            value={panelsRaw}
            onChange={(e) => setPanelsRaw(e.target.value)}
          />
        </div>
        <div className="w-40 space-y-1.5">
          <Label>Result</Label>
          <p className="flex h-9 items-center text-sm tabular-nums text-foreground">
            {endQty != null && midQty != null ? `${endQty} end · ${midQty} mid` : '—'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="cc-end-model">End clamp model</Label>
          <select
            id="cc-end-model"
            value={endId}
            onChange={(e) => setEndId(e.target.value)}
            className={selectClass}
          >
            <option value="">Select a model…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.manufacturer} {o.model} · {o.categoryLabel} · {o.available} available
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-56 flex-1 space-y-1.5">
          <Label htmlFor="cc-mid-model">Mid clamp model</Label>
          <select
            id="cc-mid-model"
            value={midId}
            onChange={(e) => setMidId(e.target.value)}
            className={selectClass}
          >
            <option value="">Select a model…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.manufacturer} {o.model} · {o.categoryLabel} · {o.available} available
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" size="sm" variant="secondary" disabled={isPending}>
          <Calculator className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {isPending ? 'Adding…' : 'Add to project'}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
