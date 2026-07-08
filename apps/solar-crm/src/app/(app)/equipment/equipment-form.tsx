'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  equipmentFormSchema,
  EQUIPMENT_CATEGORIES,
  CATEGORY_SPEC_FIELDS,
  categoryLabel,
  type EquipmentCategoryValue,
} from '@/lib/schemas';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { createEquipmentAction, updateEquipmentAction } from './actions';

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

interface FormValues {
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  warrantyMonths: string;
  price: string;
  supplierPrice: string;
  specs: Record<string, string>;
}

export interface EquipmentFormInitial {
  id: string;
  manufacturer: string;
  model: string;
  category: EquipmentCategoryValue;
  warrantyMonths: number | null;
  price: string;
  supplierPrice: string | null;
  specs: Record<string, unknown>;
  /** Category is locked when the model is already referenced (has stock/refs). */
  categoryLocked: boolean;
}

/**
 * Map stored specs to form strings, keeping only the keys the category
 * currently defines. Stored rows may carry keys from retired spec fields
 * (e.g. efficiencyPct); the strict schema would reject them with an error
 * attached to an input that is no longer rendered.
 */
function toStringSpecs(
  specs: Record<string, unknown>,
  category: EquipmentCategoryValue,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of CATEGORY_SPEC_FIELDS[category]) {
    const v = specs[f.key];
    out[f.key] = v == null ? '' : String(v);
  }
  return out;
}

/**
 * Equipment create/edit form (FR-12, AD-6). The spec inputs are driven by the
 * selected category's metadata, so validation and UI never drift. On create the
 * category is free; on edit it is disabled when the model is already referenced.
 */
export function EquipmentForm({ initial }: { initial?: EquipmentFormInitial }) {
  const router = useRouter();
  const isEdit = Boolean(initial);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(equipmentFormSchema) as never,
    defaultValues: {
      manufacturer: initial?.manufacturer ?? '',
      model: initial?.model ?? '',
      category: initial?.category ?? 'SolarPanel',
      warrantyMonths: initial?.warrantyMonths != null ? String(initial.warrantyMonths) : '',
      price: initial?.price ?? '',
      supplierPrice: initial?.supplierPrice ?? '',
      specs: initial ? toStringSpecs(initial.specs, initial.category) : {},
    },
    mode: 'onBlur',
  });

  const category = form.watch('category');
  const specFields = CATEGORY_SPEC_FIELDS[category] ?? [];

  // When the category changes (create mode), clear the previous category's spec
  // values so the strict per-category schema doesn't reject leftover keys.
  const prevCategory = useRef(category);
  useEffect(() => {
    if (prevCategory.current !== category) {
      prevCategory.current = category;
      form.setValue('specs', {});
    }
  }, [category, form]);

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const payload = {
        manufacturer: values.manufacturer,
        model: values.model,
        category: values.category,
        warrantyMonths: values.warrantyMonths,
        price: values.price,
        supplierPrice: values.supplierPrice,
        specs: values.specs,
      } as never;
      const res = isEdit
        ? await updateEquipmentAction(initial!.id, payload)
        : await createEquipmentAction(payload);
      if (!res.ok) {
        setServerError(res.error ?? 'Something went wrong.');
        if (res.fieldErrors) {
          for (const [key, message] of Object.entries(res.fieldErrors)) {
            form.setError(key as never, { message });
          }
        }
        return;
      }
      router.push(`/equipment/${res.equipmentId}`);
      router.refresh();
    });
  });

  const errors = form.formState.errors;
  const specErrors = (errors.specs ?? {}) as Record<string, { message?: string }>;

  return (
    <form onSubmit={onSubmit} className="max-w-2xl space-y-6">
      {serverError ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {serverError}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="eq-manufacturer">Manufacturer</Label>
          <Input id="eq-manufacturer" aria-invalid={!!errors.manufacturer} {...form.register('manufacturer')} />
          {errors.manufacturer ? <p className="text-xs text-destructive">{errors.manufacturer.message}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="eq-model">Model</Label>
          <Input id="eq-model" aria-invalid={!!errors.model} {...form.register('model')} />
          {errors.model ? <p className="text-xs text-destructive">{errors.model.message}</p> : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="eq-category">Category</Label>
          <select
            id="eq-category"
            className={cn(selectClass)}
            disabled={isEdit && initial!.categoryLocked}
            aria-invalid={!!errors.category}
            {...form.register('category')}
          >
            {EQUIPMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
          {isEdit && initial!.categoryLocked ? (
            <p className="text-xs text-muted-foreground">Locked — this model is already in use.</p>
          ) : null}
          {errors.category ? <p className="text-xs text-destructive">{errors.category.message}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="eq-price">Client price</Label>
          <Input id="eq-price" inputMode="decimal" placeholder="e.g. 250.00" aria-invalid={!!errors.price} {...form.register('price')} />
          {errors.price ? <p className="text-xs text-destructive">{errors.price.message}</p> : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="eq-supplier-price">Supplier price</Label>
          <Input
            id="eq-supplier-price"
            inputMode="decimal"
            placeholder="Optional, e.g. 180.00"
            aria-invalid={!!errors.supplierPrice}
            {...form.register('supplierPrice')}
          />
          {errors.supplierPrice ? (
            <p className="text-xs text-destructive">{errors.supplierPrice.message}</p>
          ) : null}
        </div>
      </div>

      <fieldset className="space-y-4 rounded-lg border border-border p-4">
        <legend className="px-1 text-sm font-medium text-foreground">
          {categoryLabel(category)} specifications
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {specFields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`eq-spec-${f.key}`}>{f.label}</Label>
              {f.kind === 'enum' ? (
                <select
                  id={`eq-spec-${f.key}`}
                  className={cn(selectClass)}
                  aria-invalid={!!specErrors[f.key]}
                  {...form.register(`specs.${f.key}` as const)}
                >
                  <option value="">Select…</option>
                  {f.options?.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  id={`eq-spec-${f.key}`}
                  inputMode={f.kind === 'string' ? 'text' : 'decimal'}
                  aria-invalid={!!specErrors[f.key]}
                  {...form.register(`specs.${f.key}` as const)}
                />
              )}
              {specErrors[f.key]?.message ? (
                <p className="text-xs text-destructive">{specErrors[f.key].message}</p>
              ) : null}
            </div>
          ))}
        </div>
      </fieldset>

      <div className="space-y-1.5">
        <Label htmlFor="eq-warranty">Warranty (months)</Label>
        <Input
          id="eq-warranty"
          inputMode="numeric"
          placeholder="Optional, e.g. 120"
          aria-invalid={!!errors.warrantyMonths}
          {...form.register('warrantyMonths')}
        />
        {errors.warrantyMonths ? <p className="text-xs text-destructive">{errors.warrantyMonths.message}</p> : null}
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create equipment'}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={isPending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
