'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { clientFormSchema, type ClientFormInput } from '@/lib/schemas';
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
import {
  createClientAction,
  updateClientAction,
  checkDuplicatesAction,
} from './actions';
import type { DuplicateMatch } from '@/modules/clients/client.service';

const EMPTY_ADDRESS = {
  label: '',
  line1: '',
  line2: '',
  city: '',
  region: '',
  postalCode: '',
  country: '',
};

export interface ClientFormValues {
  id?: string;
  name: string;
  email: string;
  phone: string;
  addresses: Array<{
    id?: string;
    label: string;
    line1: string;
    line2: string;
    city: string;
    region: string;
    postalCode: string;
    country: string;
  }>;
}

function defaultValues(initial?: ClientFormValues): ClientFormValues {
  return (
    initial ?? {
      name: '',
      email: '',
      phone: '',
      addresses: [{ ...EMPTY_ADDRESS }],
    }
  );
}

/**
 * Create/edit Client Sheet (FR-5, AD-6, UX-DR11). RHF + Zod validate the same
 * schema the Server Action re-checks. Requires >=1 address (the last one can't
 * be removed); shows a non-blocking duplicate warning; confirms before
 * discarding unsaved edits on Esc/overlay/close.
 */
export function ClientFormSheet({
  mode,
  initial,
  loadInitial,
  children,
}: {
  mode: 'create' | 'edit';
  initial?: ClientFormValues;
  /** Lazy-loader for edit: fetched when the sheet opens (avoids shipping addresses in the list). */
  loadInitial?: () => Promise<ClientFormValues | null>;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [editId, setEditId] = useState<string | undefined>(initial?.id);
  const [isPending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const savedRef = useRef(false);

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema) as never,
    defaultValues: defaultValues(initial),
    mode: 'onBlur',
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'addresses',
  });

  // Reset to a clean state whenever the sheet is (re)opened. In edit mode with a
  // lazy loader, fetch the client (with addresses) on open instead of shipping
  // them in the list payload.
  useEffect(() => {
    if (!open) return undefined;
    setServerError(null);
    setDuplicates([]);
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

  // Debounced non-blocking duplicate check on email/phone (FR-5).
  const email = form.watch('email');
  const phone = form.watch('phone');
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(async () => {
      const e = email?.trim();
      const p = phone?.trim();
      if (!e && !p) {
        setDuplicates([]);
        return;
      }
      const matches = await checkDuplicatesAction({ email: e || undefined, phone: p || undefined }, editId);
      setDuplicates(matches);
    }, 400);
    return () => clearTimeout(id);
  }, [email, phone, open, editId]);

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
      const payload = values as unknown as ClientFormInput;
      const res =
        mode === 'create'
          ? await createClientAction(payload)
          : await updateClientAction(editId as string, payload);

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

  const addressErrors = form.formState.errors.addresses;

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
          <SheetTitle>{mode === 'create' ? 'New client' : 'Edit client'}</SheetTitle>
          <SheetDescription>
            Enter contact details and at least one installation address.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-4">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading client…</p>
            ) : null}

            {serverError ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {serverError}
              </p>
            ) : null}

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="client-name">Name</Label>
                <Input id="client-name" {...form.register('name')} aria-invalid={!!form.formState.errors.name} />
                {form.formState.errors.name ? (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="client-email">Email</Label>
                  <Input id="client-email" type="email" {...form.register('email')} aria-invalid={!!form.formState.errors.email} />
                  {form.formState.errors.email ? (
                    <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="client-phone">Phone</Label>
                  <Input id="client-phone" {...form.register('phone')} aria-invalid={!!form.formState.errors.phone} />
                  {form.formState.errors.phone ? (
                    <p className="text-xs text-destructive">{form.formState.errors.phone.message}</p>
                  ) : null}
                </div>
              </div>

              {duplicates.length > 0 ? (
                <div role="status" className="flex gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                  <div>
                    <p className="font-medium text-foreground">Possible duplicate</p>
                    <p className="text-muted-foreground">
                      Matches existing: {duplicates.map((d) => d.name).join(', ')}. You can still save.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">Installation addresses</h3>
                <Button type="button" variant="outline" size="sm" onClick={() => append({ ...EMPTY_ADDRESS })}>
                  <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Add address
                </Button>
              </div>

              {typeof addressErrors?.message === 'string' ? (
                <p className="text-xs text-destructive">{addressErrors.message}</p>
              ) : null}

              {fields.map((field, index) => (
                <fieldset key={field.id} className="space-y-3 rounded-lg border border-border p-4">
                  <div className="flex items-center justify-between">
                    <legend className="text-xs font-medium text-muted-foreground">Address {index + 1}</legend>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={fields.length === 1}
                      title={fields.length === 1 ? 'At least one address is required' : 'Remove address'}
                      onClick={() => remove(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only">Remove address {index + 1}</span>
                    </Button>
                  </div>
                  <Input placeholder="Label (e.g. Rooftop, Warehouse)" {...form.register(`addresses.${index}.label`)} />
                  <div className="space-y-1.5">
                    <Input placeholder="Address line 1" {...form.register(`addresses.${index}.line1`)} aria-invalid={!!addressErrors?.[index]?.line1} />
                    {addressErrors?.[index]?.line1 ? (
                      <p className="text-xs text-destructive">{addressErrors[index]?.line1?.message}</p>
                    ) : null}
                  </div>
                  <Input placeholder="Address line 2" {...form.register(`addresses.${index}.line2`)} />
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Input placeholder="City" {...form.register(`addresses.${index}.city`)} aria-invalid={!!addressErrors?.[index]?.city} />
                      {addressErrors?.[index]?.city ? (
                        <p className="text-xs text-destructive">{addressErrors[index]?.city?.message}</p>
                      ) : null}
                    </div>
                    <Input placeholder="Region / State" {...form.register(`addresses.${index}.region`)} />
                    <Input placeholder="Postal code" {...form.register(`addresses.${index}.postalCode`)} />
                    <Input placeholder="Country" {...form.register(`addresses.${index}.country`)} />
                  </div>
                </fieldset>
              ))}
            </div>
          </div>

          <SheetFooter>
            <Button type="button" variant="outline" onClick={() => requestClose(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Saving…' : mode === 'create' ? 'Create client' : 'Save changes'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
