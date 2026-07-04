'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { supplierFormSchema, type SupplierFormInput } from '@/lib/schemas';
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
import { createSupplierAction, updateSupplierAction } from './actions';

export interface SupplierFormValues {
  id?: string;
  name: string;
  email: string;
  phone: string;
  contactName: string;
  notes: string;
}

function defaultValues(initial?: SupplierFormValues): SupplierFormValues {
  return (
    initial ?? { name: '', email: '', phone: '', contactName: '', notes: '' }
  );
}

/**
 * Create/edit Supplier Sheet (FR-15, AD-6). RHF + Zod validate the same schema
 * the Server Action re-checks. In edit mode a lazy loader fetches the record on
 * open. Confirms before discarding unsaved edits on Esc/overlay/close.
 */
export function SupplierFormSheet({
  mode,
  initial,
  loadInitial,
  children,
}: {
  mode: 'create' | 'edit';
  initial?: SupplierFormValues;
  loadInitial?: () => Promise<SupplierFormValues | null>;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(initial?.id);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const savedRef = useRef(false);

  const form = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierFormSchema) as never,
    defaultValues: defaultValues(initial),
    mode: 'onBlur',
  });

  useEffect(() => {
    if (!open) return undefined;
    setServerError(null);
    savedRef.current = false;

    if (loadInitial) {
      setLoading(true);
      form.reset(defaultValues(initial));
      let cancelled = false;
      loadInitial()
        .then((loaded) => {
          if (cancelled || !loaded) return;
          form.reset(loaded);
          setEditId(loaded.id);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    form.reset(defaultValues(initial));
    return undefined;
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

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    startTransition(async () => {
      const payload = values as unknown as SupplierFormInput;
      const res =
        mode === 'create'
          ? await createSupplierAction(payload)
          : await updateSupplierAction(editId as string, payload);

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
      router.refresh();
    });
  });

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
          <SheetTitle>{mode === 'create' ? 'New supplier' : 'Edit supplier'}</SheetTitle>
          <SheetDescription>Enter the supplier name and optional contact details.</SheetDescription>
        </SheetHeader>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
            {loading ? <p className="text-sm text-muted-foreground">Loading supplier…</p> : null}

            {serverError ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {serverError}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="supplier-name">Name</Label>
              <Input id="supplier-name" {...form.register('name')} aria-invalid={!!form.formState.errors.name} />
              {form.formState.errors.name ? (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-contact">Contact name</Label>
              <Input id="supplier-contact" {...form.register('contactName')} aria-invalid={!!form.formState.errors.contactName} />
              {form.formState.errors.contactName ? (
                <p className="text-xs text-destructive">{form.formState.errors.contactName.message}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="supplier-email">Email</Label>
                <Input id="supplier-email" type="email" {...form.register('email')} aria-invalid={!!form.formState.errors.email} />
                {form.formState.errors.email ? (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="supplier-phone">Phone</Label>
                <Input id="supplier-phone" {...form.register('phone')} aria-invalid={!!form.formState.errors.phone} />
                {form.formState.errors.phone ? (
                  <p className="text-xs text-destructive">{form.formState.errors.phone.message}</p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="supplier-notes">Notes</Label>
              <textarea
                id="supplier-notes"
                {...form.register('notes')}
                rows={4}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              />
              {form.formState.errors.notes ? (
                <p className="text-xs text-destructive">{form.formState.errors.notes.message}</p>
              ) : null}
            </div>
          </div>

          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => requestClose(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Saving…' : mode === 'create' ? 'Create supplier' : 'Save changes'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
