'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { purchaseCreateSchema, type PurchaseCreateInput } from '@/lib/schemas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { createPurchaseAction } from './actions';

export interface SupplierOption {
  id: string;
  name: string;
}

export interface EquipmentOption {
  id: string;
  manufacturer: string;
  model: string;
  categoryLabel: string;
  price: string;
}

interface PurchaseFormValues {
  supplierId: string;
  purchaseDate: string;
  items: Array<{ equipmentId: string; quantity: string; unitPrice: string }>;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function emptyItem() {
  return { equipmentId: '', quantity: '1', unitPrice: '' };
}

/**
 * Create-purchase Sheet (FR-16, AD-8). RHF + Zod validate the same schema the
 * Server Action re-checks: a supplier, a non-future date, and 1..n items each
 * with an active equipment model, quantity > 0, and unit price >= 0. Selecting a
 * model pre-fills its current catalog price as the default unit price (the value
 * that gets snapshotted). Confirms before discarding unsaved edits on close.
 */
export function PurchaseFormSheet({
  suppliers,
  equipment,
  children,
}: {
  suppliers: SupplierOption[];
  equipment: EquipmentOption[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const savedRef = useRef(false);

  const equipmentById = useMemo(
    () => new Map(equipment.map((e) => [e.id, e])),
    [equipment],
  );

  const form = useForm<PurchaseFormValues>({
    resolver: zodResolver(purchaseCreateSchema) as never,
    defaultValues: { supplierId: '', purchaseDate: today(), items: [emptyItem()] },
    mode: 'onBlur',
  });

  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    savedRef.current = false;
    form.reset({ supplierId: '', purchaseDate: today(), items: [emptyItem()] });
  }, [open]);

  function requestClose(next: boolean) {
    if (next) {
      setOpen(true);
      return;
    }
    if (isPending) return;
    if (!savedRef.current && form.formState.isDirty) {
      if (!window.confirm('Discard unsaved changes?')) return;
    }
    setOpen(false);
  }

  const watchItems = form.watch('items');
  const runningTotal = watchItems.reduce((sum, it) => {
    const q = Number(it.quantity);
    const p = Number(it.unitPrice);
    if (!Number.isFinite(q) || !Number.isFinite(p)) return sum;
    return sum + q * p;
  }, 0);

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const payload = values as unknown as PurchaseCreateInput;
      const res = await createPurchaseAction(payload);
      if (!res.ok) {
        setServerError(res.error ?? 'Something went wrong.');
        if (res.fieldErrors) {
          for (const [key, message] of Object.entries(res.fieldErrors)) {
            form.setError(key as never, { message });
          }
        }
        return;
      }
      savedRef.current = true;
      setOpen(false);
      if (res.purchaseId) router.push(`/purchases/${res.purchaseId}`);
      else router.refresh();
    });
  });

  const itemErrors = form.formState.errors.items;

  return (
    <Sheet open={open} onOpenChange={requestClose}>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent
        className="overflow-hidden"
        onEscapeKeyDown={(e) => {
          if (!savedRef.current && form.formState.isDirty) e.preventDefault();
          requestClose(false);
        }}
      >
        <SheetHeader>
          <SheetTitle>New purchase</SheetTitle>
          <SheetDescription>
            Record a delivery: pick a supplier, a date, and one or more items.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
            {serverError ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {serverError}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="purchase-supplier">Supplier</Label>
                <select
                  id="purchase-supplier"
                  {...form.register('supplierId')}
                  aria-invalid={!!form.formState.errors.supplierId}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="">Select a supplier…</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {form.formState.errors.supplierId ? (
                  <p className="text-xs text-destructive">{form.formState.errors.supplierId.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="purchase-date">Purchase date</Label>
                <Input
                  id="purchase-date"
                  type="date"
                  max={today()}
                  {...form.register('purchaseDate')}
                  aria-invalid={!!form.formState.errors.purchaseDate}
                />
                {form.formState.errors.purchaseDate ? (
                  <p className="text-xs text-destructive">{form.formState.errors.purchaseDate.message}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">Items</h3>
                <Button type="button" variant="outline" size="sm" onClick={() => append(emptyItem())}>
                  <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Add item
                </Button>
              </div>

              {typeof itemErrors?.message === 'string' ? (
                <p className="text-xs text-destructive">{itemErrors.message}</p>
              ) : null}

              {suppliers.length === 0 ? (
                <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                  No active suppliers exist yet. Add a supplier first.
                </p>
              ) : null}

              {equipment.length === 0 ? (
                <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                  No active equipment models exist yet. Add equipment first.
                </p>
              ) : null}

              {fields.map((field, index) => (
                <fieldset key={field.id} className="space-y-3 rounded-lg border border-border p-4">
                  <div className="flex items-center justify-between">
                    <legend className="text-xs font-medium text-muted-foreground">Item {index + 1}</legend>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={fields.length === 1}
                      title={fields.length === 1 ? 'At least one item is required' : 'Remove item'}
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">Remove item {index + 1}</span>
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`item-eq-${index}`}>Equipment</Label>
                    <select
                      id={`item-eq-${index}`}
                      {...form.register(`items.${index}.equipmentId`)}
                      aria-invalid={!!itemErrors?.[index]?.equipmentId}
                      onChange={(e) => {
                        form.setValue(`items.${index}.equipmentId`, e.target.value, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        const picked = equipmentById.get(e.target.value);
                        if (picked && !form.getValues(`items.${index}.unitPrice`)) {
                          form.setValue(`items.${index}.unitPrice`, picked.price, { shouldDirty: true });
                        }
                      }}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <option value="">Select equipment…</option>
                      {equipment.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.manufacturer} {e.model} · {e.categoryLabel}
                        </option>
                      ))}
                    </select>
                    {itemErrors?.[index]?.equipmentId ? (
                      <p className="text-xs text-destructive">{itemErrors[index]?.equipmentId?.message}</p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor={`item-qty-${index}`}>Quantity</Label>
                      <Input
                        id={`item-qty-${index}`}
                        inputMode="numeric"
                        {...form.register(`items.${index}.quantity`)}
                        aria-invalid={!!itemErrors?.[index]?.quantity}
                      />
                      {itemErrors?.[index]?.quantity ? (
                        <p className="text-xs text-destructive">{itemErrors[index]?.quantity?.message}</p>
                      ) : null}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`item-price-${index}`}>Unit price</Label>
                      <Input
                        id={`item-price-${index}`}
                        inputMode="decimal"
                        {...form.register(`items.${index}.unitPrice`)}
                        aria-invalid={!!itemErrors?.[index]?.unitPrice}
                      />
                      {itemErrors?.[index]?.unitPrice ? (
                        <p className="text-xs text-destructive">{itemErrors[index]?.unitPrice?.message}</p>
                      ) : null}
                    </div>
                  </div>
                </fieldset>
              ))}

              <p className="text-right text-sm text-muted-foreground">
                Estimated total: <span className="font-medium tabular-nums text-foreground">{runningTotal.toFixed(2)}</span>
              </p>
            </div>
          </div>

          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => requestClose(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || suppliers.length === 0 || equipment.length === 0}>
              {isPending ? 'Saving…' : 'Create purchase'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
